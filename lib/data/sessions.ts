import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { sessionBlocks, sessionItems, sessionLogs, sessions } from "@/lib/db/schema";
import { suggestAlternatives } from "@/lib/domain/generator";
import { buildTimeline, type ExerciseLookup, type SessionPlan, type TimelineStep } from "@/lib/domain/timeline";
import type { LevelMap } from "@/lib/domain/types";
import { getExerciseMaps, type Exercise } from "./exercises";

async function loadSession(userId: string, sessionId: string) {
  return db.query.sessions.findFirst({
    where: and(eq(sessions.id, sessionId), eq(sessions.userId, userId)),
    with: {
      week: true,
      log: { with: { feedback: true } },
      blocks: {
        orderBy: [asc(sessionBlocks.order)],
        with: { items: { orderBy: [asc(sessionItems.order)] } },
      },
    },
  });
}

export type SessionDetail = NonNullable<Awaited<ReturnType<typeof getSessionDetail>>>;

export async function getSessionDetail(userId: string, sessionId: string) {
  const [row, maps] = await Promise.all([loadSession(userId, sessionId), getExerciseMaps()]);
  if (!row) return null;
  const blocks = row.blocks.map((b) => ({
    ...b,
    items: b.items
      .map((i) => ({ ...i, exercise: maps.byId.get(i.exerciseId) }))
      .filter((i): i is typeof i & { exercise: Exercise } => Boolean(i.exercise)),
  }));
  return { ...row, blocks, library: maps.list };
}

export function toPlan(detail: SessionDetail): SessionPlan {
  return {
    runPlan: detail.runPlan,
    blocks: detail.blocks.map((b) => ({
      kind: b.kind,
      rounds: b.rounds,
      workSec: b.workSec,
      restSec: b.restSec,
      restBetweenRoundsSec: b.restBetweenRoundsSec,
      unilateralMode: b.unilateralMode,
      items: b.items.map((i) => ({ key: i.id, exerciseId: i.exerciseId, side: i.side })),
    })),
  };
}

export function lookupOf(list: Exercise[]): ExerciseLookup {
  const lookup: ExerciseLookup = {};
  for (const e of list) lookup[e.id] = { name: e.name, unilateral: e.unilateral };
  return lookup;
}

export interface ExerciseCard {
  id: string;
  slug: string;
  name: string;
  cues: string[];
  breathing: string;
  unilateral: boolean;
  level: number;
  category: Exercise["category"];
}

export function toCard(e: Exercise): ExerciseCard {
  return {
    id: e.id,
    slug: e.slug,
    name: e.name,
    cues: e.cues,
    breathing: e.breathing,
    unilateral: e.unilateral,
    level: e.level,
    category: e.category,
  };
}

/** Rated items at the end of a session: main circuit, mobility and core blocks. */
export function ratableItems(detail: SessionDetail) {
  return detail.blocks
    .filter((b) => b.kind === "circuit" || b.kind === "mobility")
    .flatMap((b) => b.items.map((i) => ({ itemId: i.id, name: i.exercise.name, category: i.exercise.category })));
}

/** Alternatives for every swappable item of the session (3 each). */
export function alternativesFor(
  detail: SessionDetail,
  opts: { equipment: Exercise["equipment"]; levels: LevelMap },
): Record<string, ExerciseCard[]> {
  const inSession = detail.blocks.flatMap((b) => b.items.map((i) => i.exercise.slug));
  const out: Record<string, ExerciseCard[]> = {};
  for (const b of detail.blocks) {
    if (b.kind === "breathing" || b.kind === "cooldown") continue;
    for (const i of b.items) {
      out[i.id] = suggestAlternatives(i.exercise, detail.library, {
        equipment: opts.equipment,
        excludeSlugs: inSession,
        levels: opts.levels,
      }).map((e) => toCard(e as Exercise));
    }
  }
  return out;
}

export interface PlayerData {
  steps: TimelineStep[];
  exercises: Record<string, ExerciseCard>;
}

export function playerData(detail: SessionDetail, alternatives: Record<string, ExerciseCard[]>): PlayerData {
  const steps = buildTimeline(toPlan(detail), lookupOf(detail.library));
  const exercises: Record<string, ExerciseCard> = {};
  for (const b of detail.blocks) for (const i of b.items) exercises[i.exercise.id] = toCard(i.exercise);
  for (const alts of Object.values(alternatives)) for (const a of alts) exercises[a.id] = a;
  return { steps, exercises };
}

export async function getSessionsForDate(userId: string, date: string) {
  return db
    .select()
    .from(sessions)
    .where(and(eq(sessions.userId, userId), eq(sessions.date, date)))
    .orderBy(asc(sessions.sessionType));
}

export async function getHistory(userId: string, limit = 50) {
  return db.query.sessionLogs.findMany({
    where: eq(sessionLogs.userId, userId),
    orderBy: [desc(sessionLogs.completedAt)],
    limit,
    with: { session: true, feedback: true },
  });
}

/** Feedback history for progression: one entry per completed session. */
export async function getFeedbackHistory(userId: string, limit = 30) {
  const [logs, maps] = await Promise.all([
    db.query.sessionLogs.findMany({
      where: eq(sessionLogs.userId, userId),
      orderBy: [desc(sessionLogs.completedAt)],
      limit,
      with: { feedback: { with: { item: true } } },
    }),
    getExerciseMaps(),
  ]);
  return logs.map((l) => ({
    completedAt: l.completedAt,
    ratings: l.feedback.flatMap((f) => {
      const ex = maps.byId.get(f.item.exerciseId);
      return ex ? [{ category: ex.category, rating: f.rating }] : [];
    }),
  }));
}
