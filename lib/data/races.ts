import "server-only";
import { and, asc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { raceGoals, sessions, weeks } from "@/lib/db/schema";
import type { IsoWeek } from "@/lib/domain/dates";
import type { RaceGoal } from "@/lib/domain/periodization";

export async function getRaceGoals(userId: string, fromDate?: string): Promise<RaceGoal[]> {
  const rows = await db
    .select()
    .from(raceGoals)
    .where(fromDate ? and(eq(raceGoals.userId, userId), gte(raceGoals.date, fromDate)) : eq(raceGoals.userId, userId))
    .orderBy(asc(raceGoals.date));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    date: r.date,
    distanceKm: r.distanceKm,
    targetTimeSec: r.targetTimeSec,
  }));
}

/**
 * Deletes the generated weeks from `from` onwards that have no completed session,
 * so they are regenerated with the current race goals.
 */
export async function invalidateWeeksFrom(userId: string, from: IsoWeek): Promise<void> {
  await db
    .delete(weeks)
    .where(
      and(
        eq(weeks.userId, userId),
        sql`(${weeks.isoYear}, ${weeks.isoWeek}) >= (${from.isoYear}, ${from.isoWeek})`,
        sql`not exists (select 1 from ${sessions} where ${sessions.weekId} = ${weeks.id} and ${sessions.status} = 'done')`,
      ),
    );
}
