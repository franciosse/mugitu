import "server-only";
import { and, asc, desc, eq, gte, isNotNull } from "drizzle-orm";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { db } from "@/lib/db";
import { activities, activityConnections, sessionLogs, sessions, userSettings, vmaSuggestions } from "@/lib/db/schema";
import {
  activityLocalDate,
  analyzeIntervals,
  isRunningActivity,
  matchSession,
  suggestVma,
  type AnalyzedSession,
} from "@/lib/domain/activities";
import { addDays, todayInTimezone } from "@/lib/domain/dates";
import { GarminApiError, GarminPersonalClient, GarminProvider } from "@/lib/providers/activity/garmin";
import type { ProviderActivity } from "@/lib/providers/activity/types";
import { getSettings } from "./settings";

export type ActivityRow = typeof activities.$inferSelect;
export type VmaSuggestionRow = typeof vmaSuggestions.$inferSelect;

/** Window of analysed sessions considered for a VMA suggestion. */
const SUGGESTION_WINDOW_DAYS = 42;

export interface ImportResult {
  imported: number;
  matched: number;
}

/**
 * Stores activities (idempotent on provider + external id), links running ones to the planned
 * session of the same day, fills the session's "réalisé" when empty, then re-evaluates the VMA rule.
 */
export async function importActivities(
  userId: string,
  items: ProviderActivity[],
  opts: { forceSessionId?: string } = {},
): Promise<ImportResult> {
  if (items.length === 0) return { imported: 0, matched: 0 };
  const settings = await getSettings(userId);
  let imported = 0;
  let matched = 0;

  for (const item of items) {
    const a = item.activity;
    const [row] = await db
      .insert(activities)
      .values({
        userId,
        provider: item.provider,
        externalId: item.externalId,
        startAt: new Date(a.startAt),
        type: a.subSport && a.subSport !== "generic" ? `${a.sport}:${a.subSport}` : a.sport,
        distanceM: Math.round(a.distanceM),
        durationSec: Math.round(a.durationSec),
        avgHr: a.avgHr !== null ? Math.round(a.avgHr) : null,
        maxHr: a.maxHr !== null ? Math.round(a.maxHr) : null,
        laps: a.laps,
        vmaAtImport: settings.vmaKmh,
      })
      .onConflictDoNothing()
      .returning({ id: activities.id });
    if (!row) continue; // already imported
    imported++;
    if (!isRunningActivity(a)) continue;

    const date = activityLocalDate(a.startAt, settings.timezone);
    const candidates = await db
      .select({ id: sessions.id, date: sessions.date, sessionType: sessions.sessionType, status: sessions.status, runPlan: sessions.runPlan })
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, userId),
          opts.forceSessionId ? eq(sessions.id, opts.forceSessionId) : eq(sessions.date, date),
        ),
      );
    const sessionId = opts.forceSessionId
      ? (candidates[0]?.id ?? null)
      : matchSession(a, candidates, settings.timezone);
    if (!sessionId) continue;
    const session = candidates.find((c) => c.id === sessionId)!;
    matched++;

    const analysis = analyzeIntervals(session.runPlan, a.laps, settings.vmaKmh);
    await db.update(activities).set({ matchedSessionId: sessionId, analysis }).where(eq(activities.id, row.id));

    // Fill the "réalisé" without overwriting what the user typed.
    const [log] = await db.select().from(sessionLogs).where(eq(sessionLogs.sessionId, sessionId));
    if (!log) {
      await db.insert(sessionLogs).values({
        sessionId,
        userId,
        completedAt: new Date(new Date(a.startAt).getTime() + a.durationSec * 1000),
        durationSec: Math.round(a.durationSec),
        distanceM: Math.round(a.distanceM),
        avgHr: a.avgHr !== null ? Math.round(a.avgHr) : null,
        rpe: null,
        notes: null,
      });
    } else {
      await db
        .update(sessionLogs)
        .set({
          durationSec: log.durationSec ?? Math.round(a.durationSec),
          distanceM: log.distanceM ?? Math.round(a.distanceM),
          avgHr: log.avgHr ?? (a.avgHr !== null ? Math.round(a.avgHr) : null),
        })
        .where(eq(sessionLogs.id, log.id));
    }
    await db.update(sessions).set({ status: "done" }).where(eq(sessions.id, sessionId));
  }

  if (matched > 0) await evaluateVmaSuggestion(userId);
  return { imported, matched };
}

/** Creates a pending VMA suggestion when the SPEC §7.2 rule is met. Never changes the VMA itself. */
export async function evaluateVmaSuggestion(userId: string): Promise<VmaSuggestionRow | null> {
  const [pending] = await db
    .select()
    .from(vmaSuggestions)
    .where(and(eq(vmaSuggestions.userId, userId), eq(vmaSuggestions.status, "pending")));
  if (pending) return pending;

  const settings = await getSettings(userId);
  const [lastDecided] = await db
    .select({ decidedAt: vmaSuggestions.decidedAt })
    .from(vmaSuggestions)
    .where(and(eq(vmaSuggestions.userId, userId), isNotNull(vmaSuggestions.decidedAt)))
    .orderBy(desc(vmaSuggestions.decidedAt))
    .limit(1);
  const windowStart = new Date(Date.now() - SUGGESTION_WINDOW_DAYS * 86_400_000);
  const since = lastDecided?.decidedAt && lastDecided.decidedAt > windowStart ? lastDecided.decidedAt : windowStart;

  const rows = await db
    .select({ startAt: activities.startAt, analysis: activities.analysis, vma: activities.vmaAtImport })
    .from(activities)
    .where(and(eq(activities.userId, userId), isNotNull(activities.analysis), gte(activities.startAt, since)))
    .orderBy(asc(activities.startAt));
  // Analyses done with another VMA are not comparable with the current targets.
  const analysed: AnalyzedSession[] = rows
    .filter((r) => r.analysis && r.vma === settings.vmaKmh)
    .map((r) => ({
      date: r.startAt.toISOString().slice(0, 10),
      medianDeltaPct: r.analysis!.medianDeltaPct,
      meanHr: r.analysis!.meanHr,
      hrDriftPct: r.analysis!.hrDriftPct,
    }));

  const suggestion = suggestVma({ currentVma: settings.vmaKmh, sessions: analysed, hrMax: settings.hrMax });
  if (!suggestion) return null;
  const [created] = await db
    .insert(vmaSuggestions)
    .values({ userId, currentVma: settings.vmaKmh, suggestedVma: suggestion.suggestedVma, reason: suggestion.reason })
    .returning();
  return created;
}

export async function getPendingSuggestion(userId: string): Promise<VmaSuggestionRow | null> {
  const [row] = await db
    .select()
    .from(vmaSuggestions)
    .where(and(eq(vmaSuggestions.userId, userId), eq(vmaSuggestions.status, "pending")))
    .orderBy(desc(vmaSuggestions.createdAt))
    .limit(1);
  return row ?? null;
}

/** The user accepts or refuses: only an explicit acceptance changes the VMA. */
export async function decideSuggestion(userId: string, id: string, accept: boolean): Promise<boolean> {
  const [s] = await db
    .select()
    .from(vmaSuggestions)
    .where(and(eq(vmaSuggestions.id, id), eq(vmaSuggestions.userId, userId), eq(vmaSuggestions.status, "pending")));
  if (!s) return false;
  await db.transaction(async (tx) => {
    await tx
      .update(vmaSuggestions)
      .set({ status: accept ? "accepted" : "rejected", decidedAt: new Date() })
      .where(eq(vmaSuggestions.id, id));
    if (accept) await tx.update(userSettings).set({ vmaKmh: s.suggestedVma }).where(eq(userSettings.userId, userId));
  });
  return true;
}

export async function getSessionActivities(userId: string, sessionId: string): Promise<ActivityRow[]> {
  return db
    .select()
    .from(activities)
    .where(and(eq(activities.userId, userId), eq(activities.matchedSessionId, sessionId)))
    .orderBy(asc(activities.startAt));
}

export async function getRecentActivities(userId: string, limit = 30): Promise<ActivityRow[]> {
  return db.select().from(activities).where(eq(activities.userId, userId)).orderBy(desc(activities.startAt)).limit(limit);
}

// ───────────────────────── Garmin connection ─────────────────────────

export type GarminConnection = Omit<typeof activityConnections.$inferSelect, "encryptedToken">;

export async function getGarminConnection(userId: string): Promise<GarminConnection | null> {
  const [row] = await db
    .select()
    .from(activityConnections)
    .where(and(eq(activityConnections.userId, userId), eq(activityConnections.provider, "garmin")));
  if (!row) return null;
  // Never expose the (encrypted) key beyond the data layer.
  const { encryptedToken: _secret, ...safe } = row;
  void _secret;
  return safe;
}

/** Validates the key against Garmin (token exchange) before storing it encrypted. */
export async function connectGarmin(userId: string, apiKey: string): Promise<void> {
  await new GarminPersonalClient(apiKey).bearer();
  const encryptedToken = encryptSecret(apiKey);
  await db
    .insert(activityConnections)
    .values({ userId, provider: "garmin", encryptedToken, status: "ok", lastError: null })
    .onConflictDoUpdate({
      target: [activityConnections.userId, activityConnections.provider],
      set: { encryptedToken, status: "ok", lastError: null },
    });
}

export async function disconnectGarmin(userId: string): Promise<void> {
  await db
    .delete(activityConnections)
    .where(and(eq(activityConnections.userId, userId), eq(activityConnections.provider, "garmin")));
}

export interface SyncResult extends ImportResult {
  ok: boolean;
  error?: string;
}

/** Imports the new activities since the last sync (first sync: 30 days back). */
export async function syncGarmin(userId: string): Promise<SyncResult> {
  const [conn] = await db
    .select()
    .from(activityConnections)
    .where(and(eq(activityConnections.userId, userId), eq(activityConnections.provider, "garmin")));
  if (!conn?.encryptedToken) return { ok: false, imported: 0, matched: 0, error: "Garmin n'est pas connecté" };

  const settings = await getSettings(userId);
  const today = todayInTimezone(new Date(), settings.timezone);
  const startDate = conn.lastSyncAt
    ? addDays(todayInTimezone(conn.lastSyncAt, settings.timezone), -3)
    : addDays(today, -30);

  try {
    const provider = new GarminProvider(new GarminPersonalClient(decryptSecret(conn.encryptedToken)));
    const known = await db
      .select({ externalId: activities.externalId })
      .from(activities)
      .where(and(eq(activities.userId, userId), eq(activities.provider, "garmin")));
    const items = await provider.fetchActivities({ startDate, endDate: addDays(today, 1) }, new Set(known.map((k) => k.externalId)));
    const result = await importActivities(userId, items);
    await db
      .update(activityConnections)
      .set({ lastSyncAt: new Date(), status: "ok", lastError: null })
      .where(eq(activityConnections.id, conn.id));
    return { ok: true, ...result };
  } catch (err) {
    const error = err instanceof GarminApiError || err instanceof Error ? err.message : "Erreur inconnue";
    await db.update(activityConnections).set({ status: "error", lastError: error }).where(eq(activityConnections.id, conn.id));
    return { ok: false, imported: 0, matched: 0, error };
  }
}

/** Users with a Garmin connection (daily cron). */
export async function garminUserIds(): Promise<string[]> {
  const rows = await db
    .select({ userId: activityConnections.userId })
    .from(activityConnections)
    .where(and(eq(activityConnections.provider, "garmin"), isNotNull(activityConnections.encryptedToken)));
  return rows.map((r) => r.userId);
}
