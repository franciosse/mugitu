import { eq, sql } from "drizzle-orm";
import { DEFAULT_LEVEL } from "@/lib/domain/generator";
import { DEFAULT_WEEK_TEMPLATE } from "@/lib/domain/templates";
import { PROGRESSION_CATEGORIES } from "@/lib/domain/types";
import type { Db } from "../index";
import { dayTemplates, exercises, userGoalLevels, userSettings, weekTemplates } from "../schema";
import { EXERCISES } from "./exercises";

export async function seedExercises(db: Db): Promise<number> {
  await db
    .insert(exercises)
    .values(EXERCISES.map((e) => ({ ...e, mediaUrl: e.mediaUrl ?? null, contraindications: e.contraindications ?? null })))
    .onConflictDoUpdate({
      target: exercises.slug,
      set: {
        name: sql`excluded.name`,
        goals: sql`excluded.goals`,
        category: sql`excluded.category`,
        level: sql`excluded.level`,
        equipment: sql`excluded.equipment`,
        cues: sql`excluded.cues`,
        breathing: sql`excluded.breathing`,
        unilateral: sql`excluded.unilateral`,
        mediaUrl: sql`excluded.media_url`,
        contraindications: sql`excluded.contraindications`,
      },
    });
  return EXERCISES.length;
}

/** Idempotent: default settings, levels and weekly template for a user. */
export async function ensureUserSetup(db: Db, userId: string): Promise<void> {
  await db.insert(userSettings).values({ userId }).onConflictDoNothing();
  await db
    .insert(userGoalLevels)
    .values(PROGRESSION_CATEGORIES.map((category) => ({ userId, category, level: DEFAULT_LEVEL })))
    .onConflictDoNothing();

  const existing = await db.select({ id: weekTemplates.id }).from(weekTemplates).where(eq(weekTemplates.userId, userId)).limit(1);
  if (existing.length > 0) return;
  await db.transaction(async (tx) => {
    const [tpl] = await tx.insert(weekTemplates).values({ userId, name: "Semaine type", isActive: true }).returning();
    await tx
      .insert(dayTemplates)
      .values(DEFAULT_WEEK_TEMPLATE.map((d) => ({ weekTemplateId: tpl.id, weekday: d.weekday, sessionType: d.sessionType, params: d.params })));
  });
}
