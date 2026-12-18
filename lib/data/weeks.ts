import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { dayTemplates, sessionBlocks, sessionItems, sessions, weeks, weekTemplates } from "@/lib/db/schema";
import { ensureUserSetup } from "@/lib/db/seed/run";
import { addDays, mondayOfIsoWeek, shiftWeek, type IsoWeek } from "@/lib/domain/dates";
import { generateWeek, slotHistoryOf, type GeneratedWeek, type SlotHistory } from "@/lib/domain/generator";
import { adaptTemplate, phaseForWeek, type PhaseInfo } from "@/lib/domain/periodization";
import type { DayTemplate, DayTemplateParams } from "@/lib/domain/templates";
import { getExerciseMaps, type Exercise } from "./exercises";
import { getRaceGoals } from "./races";
import { getLevels, getSettings, type UserSettings } from "./settings";

export type SessionRow = typeof sessions.$inferSelect;
export type WeekRow = typeof weeks.$inferSelect;
export interface WeekWithSessions extends WeekRow {
  sessions: SessionRow[];
}

async function findWeek(userId: string, week: IsoWeek): Promise<WeekWithSessions | null> {
  const row = await db.query.weeks.findFirst({
    where: and(eq(weeks.userId, userId), eq(weeks.isoYear, week.isoYear), eq(weeks.isoWeek, week.isoWeek)),
    with: { sessions: { orderBy: [asc(sessions.date)] } },
  });
  return row ?? null;
}

async function loadTemplate(userId: string): Promise<DayTemplate[]> {
  const load = () =>
    db
      .select({ weekday: dayTemplates.weekday, sessionType: dayTemplates.sessionType, params: dayTemplates.params })
      .from(dayTemplates)
      .innerJoin(weekTemplates, eq(dayTemplates.weekTemplateId, weekTemplates.id))
      .where(and(eq(weekTemplates.userId, userId), eq(weekTemplates.isActive, true)))
      .orderBy(asc(dayTemplates.weekday));
  let rows = await load();
  if (rows.length === 0) {
    await ensureUserSetup(db, userId);
    rows = await load();
  }
  return rows;
}

/** User settings override some template run parameters. */
function applySettings(params: DayTemplateParams, settings: UserSettings): DayTemplateParams {
  const run = params.run;
  if (!run) return params;
  if (run.kind === "vma") return { ...params, run: { ...run, split: settings.vmaSplit, pyramid: settings.vmaPyramid } };
  if (run.kind === "long") return { ...params, run: { ...run, baseMin: settings.longRunBaseMin } };
  return params;
}

/** Slot history (slotKey → slug) of a stored week, or undefined if not generated. */
async function storedSlotHistory(userId: string, week: IsoWeek, byId: Map<string, Exercise>): Promise<SlotHistory | undefined> {
  const row = await db.query.weeks.findFirst({
    where: and(eq(weeks.userId, userId), eq(weeks.isoYear, week.isoYear), eq(weeks.isoWeek, week.isoWeek)),
    with: {
      sessions: {
        with: {
          blocks: {
            orderBy: [asc(sessionBlocks.order)],
            with: { items: { orderBy: [asc(sessionItems.order)] } },
          },
        },
      },
    },
  });
  if (!row) return undefined;
  return slotHistoryOf(
    row.sessions.map((s) => ({
      sessionType: s.sessionType,
      blocks: s.blocks.map((b) => ({
        items: b.items.map((i) => ({ exerciseSlug: byId.get(i.exerciseId)?.slug ?? i.exerciseId })),
      })),
    })),
  );
}

async function persistWeek(
  userId: string,
  generated: GeneratedWeek,
  bySlug: Map<string, Exercise>,
  info: PhaseInfo,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [week] = await tx
      .insert(weeks)
      .values({
        userId,
        isoYear: generated.isoYear,
        isoWeek: generated.isoWeek,
        cycleWeek: generated.cycleWeek,
        seed: generated.seed,
        phase: info.phase,
        raceGoalId: info.race?.id ?? null,
      })
      .onConflictDoNothing()
      .returning();
    if (!week) return; // generated concurrently by another request

    const insertedSessions = await tx
      .insert(sessions)
      .values(
        generated.sessions.map((s) => ({
          weekId: week.id,
          userId,
          date: s.date,
          sessionType: s.sessionType,
          optional: s.optional,
          estimatedMin: s.estimatedMin,
          runPlan: s.runPlan,
        })),
      )
      .returning({ id: sessions.id });

    const blockRows = generated.sessions.flatMap((s, si) =>
      s.blocks.map((b, order) => ({
        sessionId: insertedSessions[si].id,
        order,
        kind: b.kind,
        rounds: b.rounds,
        workSec: b.workSec,
        restSec: b.restSec,
        restBetweenRoundsSec: b.restBetweenRoundsSec,
        unilateralMode: b.unilateralMode,
      })),
    );
    if (blockRows.length === 0) return;
    const insertedBlocks = await tx.insert(sessionBlocks).values(blockRows).returning({ id: sessionBlocks.id });

    const generatedBlocks = generated.sessions.flatMap((s) => s.blocks);
    const itemRows = generatedBlocks.flatMap((b, bi) =>
      b.items.map((it, order) => {
        const ex = bySlug.get(it.exerciseSlug);
        if (!ex) throw new Error(`Unknown exercise ${it.exerciseSlug}`);
        return {
          blockId: insertedBlocks[bi].id,
          order,
          exerciseId: ex.id,
          side: it.side === "alternate" || it.side === "left" || it.side === "right" ? it.side : null,
        };
      }),
    );
    if (itemRows.length > 0) await tx.insert(sessionItems).values(itemRows);
  });
}

/** Returns the stored week, generating and persisting it on first access. */
export async function getOrCreateWeek(userId: string, week: IsoWeek): Promise<WeekWithSessions> {
  const existing = await findWeek(userId, week);
  if (existing) return existing;

  // Races from the previous week on (recovery week after a race).
  const racesFrom = addDays(mondayOfIsoWeek(week), -7);
  const [{ list, byId, bySlug }, template, settings, { levels }, races] = await Promise.all([
    getExerciseMaps(),
    loadTemplate(userId),
    getSettings(userId),
    getLevels(userId),
    getRaceGoals(userId, racesFrom),
  ]);
  const info = phaseForWeek(week, races);
  const adapted = adaptTemplate(
    template.map((d) => ({ ...d, params: applySettings(d.params, settings) })),
    info,
    { baseLongMin: settings.longRunBaseMin, vmaKmh: settings.vmaKmh },
  );
  const [previousWeek, twoWeeksAgo] = await Promise.all([
    storedSlotHistory(userId, shiftWeek(week, -1), byId),
    storedSlotHistory(userId, shiftWeek(week, -2), byId),
  ]);

  const generated = generateWeek({
    userId,
    week,
    template: adapted,
    exercises: list,
    levels,
    equipment: settings.equipment,
    hiit: { workSec: settings.hiitWorkSec, restSec: settings.hiitRestSec },
    previousWeek,
    twoWeeksAgo,
  });
  await persistWeek(userId, generated, bySlug, info);

  const created = await findWeek(userId, week);
  if (!created) throw new Error("Week generation failed");
  return created;
}

/** Deletes a week that has no completed session so it is regenerated with the current settings. */
export async function deleteWeekIfUntouched(userId: string, week: IsoWeek): Promise<boolean> {
  const existing = await findWeek(userId, week);
  if (!existing) return true;
  if (existing.sessions.some((s) => s.status === "done")) return false;
  await db.delete(weeks).where(and(eq(weeks.id, existing.id), eq(weeks.userId, userId)));
  return true;
}

