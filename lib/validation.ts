// zod schemas for every Server Action input.
import { z } from "zod";
import { EQUIPMENT } from "@/lib/domain/types";
import { parseDurationInput } from "@/lib/format";

export const uuid = z.uuid();

export const sessionLogSchema = z.object({
  sessionId: uuid,
  rpe: z.number().int().min(1).max(10).nullable(),
  notes: z.string().trim().max(2000).nullable().optional(),
  durationSec: z.number().int().min(0).max(24 * 3600).nullable().optional(),
  distanceM: z.number().int().min(0).max(500_000).nullable().optional(),
  avgHr: z.number().int().min(30).max(250).nullable().optional(),
  feedback: z
    .array(z.object({ itemId: uuid, rating: z.enum(["easy", "ok", "hard"]) }))
    .max(100)
    .default([]),
  /** Client timestamp (offline queue): when the session was actually completed. */
  completedAt: z.iso.datetime().optional(),
});
export type SessionLogInput = z.input<typeof sessionLogSchema>;

export const swapSchema = z.object({ itemId: uuid, exerciseId: uuid });

export const statusSchema = z.object({ sessionId: uuid, status: z.enum(["planned", "skipped"]) });

const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("false"), z.null(), z.undefined()])
  .transform((v) => v === "on" || v === "true");

export const settingsSchema = z.object({
  vmaKmh: z.coerce.number().min(8).max(30),
  hiitWorkSec: z.coerce.number().int().min(10).max(120),
  hiitRestSec: z.coerce.number().int().min(5).max(120),
  longRunBaseMin: z.coerce.number().int().min(20).max(240),
  equipment: z.array(z.enum(EQUIPMENT)).default([]),
  vmaSplit: checkbox,
  vmaPyramid: checkbox,
  soundOn: checkbox,
  voiceOn: checkbox,
  vibrationOn: checkbox,
  hrMax: z
    .union([z.literal(""), z.null(), z.coerce.number().int().min(120, "FC max trop basse").max(230, "FC max trop haute")])
    .transform((v) => (v === "" || v === null ? null : v)),
  timezone: z.string().min(1).max(64).refine((tz) => {
    try {
      new Intl.DateTimeFormat("fr-FR", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Fuseau horaire invalide"),
});

export function settingsFromForm(form: FormData) {
  return settingsSchema.safeParse({
    vmaKmh: form.get("vmaKmh"),
    hiitWorkSec: form.get("hiitWorkSec"),
    hiitRestSec: form.get("hiitRestSec"),
    longRunBaseMin: form.get("longRunBaseMin"),
    equipment: form.getAll("equipment"),
    vmaSplit: form.get("vmaSplit"),
    vmaPyramid: form.get("vmaPyramid"),
    soundOn: form.get("soundOn"),
    voiceOn: form.get("voiceOn"),
    vibrationOn: form.get("vibrationOn"),
    hrMax: form.get("hrMax"),
    timezone: form.get("timezone"),
  });
}

export const milestoneSchema = z.object({ key: z.string().min(1).max(64), achieved: z.boolean() });

export const weekKeySchema = z.string().regex(/^\d{4}-W\d{1,2}$/);

export const raceGoalSchema = z
  .object({
    name: z.string().trim().min(1, "Donne un nom à la course").max(80),
    date: z.iso.date("Date invalide"),
    distanceKm: z.coerce.number().min(1, "Distance trop courte").max(250, "Distance trop longue"),
    targetTime: z
      .string()
      .optional()
      .transform((v, ctx) => {
        const sec = parseDurationInput(v ?? "");
        if (sec !== null && (!Number.isFinite(sec) || sec <= 0)) {
          ctx.addIssue({ code: "custom", message: "Temps visé invalide (ex. 1:45:00)" });
          return z.NEVER;
        }
        return sec;
      }),
  })
  .transform(({ targetTime, distanceKm, ...rest }) => ({
    ...rest,
    distanceKm: Math.round(distanceKm * 1000) / 1000,
    targetTimeSec: targetTime,
  }));

export function raceGoalFromForm(form: FormData) {
  return raceGoalSchema.safeParse({
    name: form.get("name"),
    date: form.get("date"),
    distanceKm: String(form.get("distanceKm") ?? "").replace(",", "."),
    targetTime: form.get("targetTime") ?? "",
  });
}

export const garminKeySchema = z.object({
  apiKey: z.string().trim().min(8, "Clé API trop courte").max(2000),
});

export const MAX_FIT_BYTES = 4 * 1024 * 1024;
