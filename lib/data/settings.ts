import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { userGoalLevels, userSettings } from "@/lib/db/schema";
import { ensureUserSetup } from "@/lib/db/seed/run";
import type { Category, LevelMap } from "@/lib/domain/types";

export type UserSettings = typeof userSettings.$inferSelect;

export async function getSettings(userId: string): Promise<UserSettings> {
  const [row] = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
  if (row) return row;
  await ensureUserSetup(db, userId);
  const [created] = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
  return created;
}

export async function getLevels(userId: string): Promise<{ levels: LevelMap; since: Partial<Record<Category, Date>> }> {
  const rows = await db.select().from(userGoalLevels).where(eq(userGoalLevels.userId, userId));
  const levels: LevelMap = {};
  const since: Partial<Record<Category, Date>> = {};
  for (const r of rows) {
    levels[r.category] = r.level;
    since[r.category] = r.updatedAt;
  }
  return { levels, since };
}
