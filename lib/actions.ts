"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import {
  exercises,
  goalMilestones,
  raceGoals,
  itemFeedback,
  sessionBlocks,
  sessionItems,
  sessionLogs,
  sessions,
  userGoalLevels,
  userSettings,
} from "@/lib/db/schema";
import { getFeedbackHistory } from "@/lib/data/sessions";
import {
  connectGarmin,
  decideSuggestion,
  disconnectGarmin,
  importActivities,
  syncGarmin,
} from "@/lib/data/activities";
import { invalidateWeeksFrom } from "@/lib/data/races";
import { MissingEncryptionKeyError } from "@/lib/crypto";
import { FitParseError, parseFit } from "@/lib/providers/activity/fit";
import { GarminApiError } from "@/lib/providers/activity/garmin";
import { getLevels, getSettings } from "@/lib/data/settings";
import { deleteWeekIfUntouched } from "@/lib/data/weeks";
import { getIsoWeek, parseWeekKey, todayInTimezone } from "@/lib/domain/dates";
import { computeLevelChanges, MUSCLE_UP_MILESTONES, type LevelChange } from "@/lib/domain/progression";
import { CATEGORY_LABELS } from "@/lib/domain/types";
import { requireUserId } from "@/lib/session";
import {
  garminKeySchema,
  MAX_FIT_BYTES,
  milestoneSchema,
  raceGoalFromForm,
  sessionLogSchema,
  settingsFromForm,
  statusSchema,
  swapSchema,
  uuid,
  weekKeySchema,
  type SessionLogInput,
} from "@/lib/validation";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

function refreshAll() {
  revalidatePath("/", "layout");
}

async function ownsSession(userId: string, sessionId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)));
  return Boolean(row);
}

/** Swaps the exercise of a session item ("Changer"). */
export async function swapExercise(input: { itemId: string; exerciseId: string }): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = swapSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Requête invalide" };

  const [item] = await db
    .select({ id: sessionItems.id, sessionId: sessions.id, status: sessions.status })
    .from(sessionItems)
    .innerJoin(sessionBlocks, eq(sessionItems.blockId, sessionBlocks.id))
    .innerJoin(sessions, eq(sessionBlocks.sessionId, sessions.id))
    .where(and(eq(sessionItems.id, parsed.data.itemId), eq(sessions.userId, userId)));
  if (!item) return { ok: false, error: "Exercice introuvable" };

  const [ex] = await db.select().from(exercises).where(eq(exercises.id, parsed.data.exerciseId));
  if (!ex) return { ok: false, error: "Exercice inconnu" };

  await db
    .update(sessionItems)
    .set({ exerciseId: ex.id, side: ex.unilateral ? "alternate" : null })
    .where(eq(sessionItems.id, item.id));
  refreshAll();
  return { ok: true, data: undefined };
}

/** Saves the end-of-session feedback (idempotent: used by the offline queue) and applies progression. */
export async function saveSessionLog(input: SessionLogInput): Promise<ActionResult<{ levelChanges: LevelChange[] }>> {
  const userId = await requireUserId();
  const parsed = sessionLogSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Données invalides" };
  const data = parsed.data;
  if (!(await ownsSession(userId, data.sessionId))) return { ok: false, error: "Séance introuvable" };

  // Only items of this session can be rated.
  const itemIds = data.feedback.map((f) => f.itemId);
  const validItems = itemIds.length
    ? await db
        .select({ id: sessionItems.id })
        .from(sessionItems)
        .innerJoin(sessionBlocks, eq(sessionItems.blockId, sessionBlocks.id))
        .where(and(eq(sessionBlocks.sessionId, data.sessionId), inArray(sessionItems.id, itemIds)))
    : [];
  const valid = new Set(validItems.map((v) => v.id));
  const completedAt = data.completedAt ? new Date(data.completedAt) : new Date();

  await db.transaction(async (tx) => {
    const values = {
      sessionId: data.sessionId,
      userId,
      completedAt,
      rpe: data.rpe,
      notes: data.notes || null,
      durationSec: data.durationSec ?? null,
      distanceM: data.distanceM ?? null,
      avgHr: data.avgHr ?? null,
    };
    const [log] = await tx
      .insert(sessionLogs)
      .values(values)
      .onConflictDoUpdate({ target: sessionLogs.sessionId, set: values })
      .returning({ id: sessionLogs.id });
    await tx.delete(itemFeedback).where(eq(itemFeedback.sessionLogId, log.id));
    const fb = data.feedback.filter((f) => valid.has(f.itemId));
    if (fb.length > 0) {
      await tx.insert(itemFeedback).values(fb.map((f) => ({ sessionLogId: log.id, sessionItemId: f.itemId, rating: f.rating })));
    }
    await tx.update(sessions).set({ status: "done" }).where(eq(sessions.id, data.sessionId));
  });

  // Progression (SPEC §4.3)
  const [{ levels, since }, history] = await Promise.all([getLevels(userId), getFeedbackHistory(userId)]);
  const levelChanges = computeLevelChanges(levels, history, since);
  for (const c of levelChanges) {
    await db
      .update(userGoalLevels)
      .set({ level: c.to, updatedAt: new Date() })
      .where(and(eq(userGoalLevels.userId, userId), eq(userGoalLevels.category, c.category)));
  }
  refreshAll();
  return { ok: true, data: { levelChanges } };
}

export async function setSessionStatus(input: { sessionId: string; status: "planned" | "skipped" }): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Requête invalide" };
  await db
    .update(sessions)
    .set({ status: parsed.data.status })
    .where(and(eq(sessions.id, parsed.data.sessionId), eq(sessions.userId, userId)));
  refreshAll();
  return { ok: true, data: undefined };
}

export async function updateSettings(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = settingsFromForm(form);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => i.message).join(" · ") };
  }
  const equipment = Array.from(new Set([...parsed.data.equipment, "none" as const]));
  await db
    .insert(userSettings)
    .values({ userId, ...parsed.data, equipment })
    .onConflictDoUpdate({ target: userSettings.userId, set: { ...parsed.data, equipment } });
  refreshAll();
  return { ok: true, data: undefined };
}

export async function setLevel(input: { category: string; level: number }): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!(input.category in CATEGORY_LABELS) || !Number.isInteger(input.level) || input.level < 1 || input.level > 5) {
    return { ok: false, error: "Niveau invalide" };
  }
  await db
    .update(userGoalLevels)
    .set({ level: input.level, updatedAt: new Date() })
    .where(and(eq(userGoalLevels.userId, userId), eq(userGoalLevels.category, input.category as never)));
  refreshAll();
  return { ok: true, data: undefined };
}

export async function toggleMilestone(input: { key: string; achieved: boolean }): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = milestoneSchema.safeParse(input);
  if (!parsed.success || !MUSCLE_UP_MILESTONES.some((m) => m.key === parsed.data.key)) {
    return { ok: false, error: "Palier inconnu" };
  }
  if (parsed.data.achieved) {
    await db.insert(goalMilestones).values({ userId, key: parsed.data.key }).onConflictDoNothing();
  } else {
    await db.delete(goalMilestones).where(and(eq(goalMilestones.userId, userId), eq(goalMilestones.key, parsed.data.key)));
  }
  refreshAll();
  return { ok: true, data: undefined };
}

/** Regenerates a week (only if no session is done yet), e.g. after changing settings. */
export async function regenerateWeek(key: string): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = weekKeySchema.safeParse(key);
  const week = parsed.success ? parseWeekKey(parsed.data) : null;
  if (!week) return { ok: false, error: "Semaine invalide" };
  const ok = await deleteWeekIfUntouched(userId, week);
  if (!ok) return { ok: false, error: "Impossible : une séance de cette semaine est déjà faite" };
  refreshAll();
  return { ok: true, data: undefined };
}

/** Regenerates the current and future weeks that have nothing done yet. */
async function replanFromToday(userId: string) {
  const settings = await getSettings(userId);
  await invalidateWeeksFrom(userId, getIsoWeek(todayInTimezone(new Date(), settings.timezone)));
}

export async function addRaceGoal(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = raceGoalFromForm(form);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => i.message).join(" · ") };
  const settings = await getSettings(userId);
  if (parsed.data.date < todayInTimezone(new Date(), settings.timezone)) {
    return { ok: false, error: "La date de la course est passée" };
  }
  await db.insert(raceGoals).values({ userId, ...parsed.data });
  await replanFromToday(userId);
  refreshAll();
  return { ok: true, data: undefined };
}

export async function deleteRaceGoal(id: string): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Objectif introuvable" };
  await db.delete(raceGoals).where(and(eq(raceGoals.id, id), eq(raceGoals.userId, userId)));
  await replanFromToday(userId);
  refreshAll();
  return { ok: true, data: undefined };
}

// ───────────────────────── Activities (.FIT, Garmin) ─────────────────────────

function importMessage(imported: number, matched: number): string {
  if (imported === 0) return "Aucune nouvelle activité";
  const a = `${imported} activité${imported > 1 ? "s" : ""} importée${imported > 1 ? "s" : ""}`;
  return matched > 0 ? `${a}, ${matched} rattachée${matched > 1 ? "s" : ""} à une séance` : `${a} (aucune séance de course ce jour-là)`;
}

/** Manual .FIT upload (optionally attached to a given session). */
export async function uploadActivity(_prev: ActionResult<string> | null, form: FormData): Promise<ActionResult<string>> {
  const userId = await requireUserId();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choisis un fichier .FIT" };
  if (file.size > MAX_FIT_BYTES) return { ok: false, error: "Fichier trop gros (4 Mo max)" };
  const rawSession = form.get("sessionId");
  const sessionId = typeof rawSession === "string" && uuid.safeParse(rawSession).success ? rawSession : undefined;
  try {
    const activity = parseFit(new Uint8Array(await file.arrayBuffer()));
    const { imported, matched } = await importActivities(
      userId,
      [{ provider: "fit", externalId: `fit:${activity.startAt}`, activity }],
      { forceSessionId: sessionId },
    );
    refreshAll();
    if (imported === 0) return { ok: true, data: "Cette activité est déjà importée" };
    return { ok: true, data: importMessage(imported, matched) };
  } catch (err) {
    return { ok: false, error: err instanceof FitParseError ? err.message : "Import impossible" };
  }
}

export async function saveGarminKey(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = garminKeySchema.safeParse({ apiKey: form.get("apiKey") });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    await connectGarmin(userId, parsed.data.apiKey);
  } catch (err) {
    if (err instanceof MissingEncryptionKeyError || err instanceof GarminApiError) return { ok: false, error: err.message };
    return { ok: false, error: "Impossible de joindre Garmin" };
  }
  refreshAll();
  return { ok: true, data: undefined };
}

export async function disconnectGarminAction(): Promise<ActionResult> {
  const userId = await requireUserId();
  await disconnectGarmin(userId);
  refreshAll();
  return { ok: true, data: undefined };
}

export async function syncGarminNow(): Promise<ActionResult<string>> {
  const userId = await requireUserId();
  const res = await syncGarmin(userId);
  refreshAll();
  return res.ok ? { ok: true, data: importMessage(res.imported, res.matched) } : { ok: false, error: res.error ?? "Échec" };
}

/** Accept / refuse a VMA suggestion. The VMA only changes on an explicit acceptance. */
export async function decideVmaSuggestion(input: { id: string; accept: boolean }): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!uuid.safeParse(input.id).success) return { ok: false, error: "Suggestion introuvable" };
  const ok = await decideSuggestion(userId, input.id, input.accept === true);
  if (!ok) return { ok: false, error: "Suggestion introuvable" };
  refreshAll();
  return { ok: true, data: undefined };
}
