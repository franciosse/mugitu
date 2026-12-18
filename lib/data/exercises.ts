import "server-only";
import { asc } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { exercises } from "@/lib/db/schema";
import type { ExerciseDef } from "@/lib/domain/types";

export type Exercise = ExerciseDef & { id: string };

/** Shared exercise library (same for all users): cached on the server. */
export async function getExerciseLibrary(): Promise<Exercise[]> {
  "use cache";
  cacheTag("exercises");
  cacheLife("hours");
  const rows = await db.select().from(exercises).orderBy(asc(exercises.name));
  return rows.map((r) => ({ ...r, cues: r.cues ?? [] }));
}

export async function getExerciseMaps() {
  const list = await getExerciseLibrary();
  return {
    list,
    byId: new Map(list.map((e) => [e.id, e])),
    bySlug: new Map(list.map((e) => [e.slug, e])),
  };
}
