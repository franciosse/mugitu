// Deterministic weekly generator (SPEC §4.2). Same user + same ISO week + same inputs = same result.
import { cycleWeekOf, weekDates, type IsoWeek } from "./dates";
import { createRng, pickOne, weekSeed, type Rng } from "./rng";
import {
  buildActivationPlan,
  buildHillsPlan,
  buildLongRunPlan,
  buildRacePlan,
  buildRecoveryPlan,
  buildThresholdPlan,
  buildVmaPlan,
  type CycleWeek,
  type RunPlan,
} from "./run";
import type { BlockSpec, DayTemplate, RunSpec, SlotSpec, UnilateralMode } from "./templates";
import { estimateMinutes, type ExerciseLookup, type PlanBlock } from "./timeline";
import {
  PROGRESSION_CATEGORIES,
  type BlockKind,
  type Category,
  type Equipment,
  type ExerciseDef,
  type ItemSide,
  type LevelMap,
  type SessionType,
} from "./types";

export const DEFAULT_LEVEL = 2;

export interface HiitSettings {
  workSec: number;
  restSec: number;
}

export interface GeneratedItem {
  exerciseSlug: string;
  side: ItemSide;
  slotKey: string;
}

export interface GeneratedBlock {
  kind: BlockKind;
  rounds: number;
  workSec: number;
  restSec: number;
  restBetweenRoundsSec: number;
  unilateralMode: UnilateralMode;
  items: GeneratedItem[];
}

export interface GeneratedSession {
  weekday: number;
  date: string;
  sessionType: SessionType;
  optional: boolean;
  estimatedMin: number;
  runPlan: RunPlan | null;
  blocks: GeneratedBlock[];
}

export interface GeneratedWeek {
  isoYear: number;
  isoWeek: number;
  cycleWeek: CycleWeek;
  seed: number;
  sessions: GeneratedSession[];
}

/** slotKey → exercise slug, for one previous week. */
export type SlotHistory = Record<string, string>;

export interface GenerateWeekInput {
  userId: string;
  week: IsoWeek;
  template: DayTemplate[];
  exercises: ExerciseDef[];
  levels: LevelMap;
  equipment: Equipment[];
  hiit: HiitSettings;
  /** Slots of the previous week (S-1): an exercise is never reused at the same slot. */
  previousWeek?: SlotHistory;
  /** Slots of the week before (S-2): soft preference to avoid these too. */
  twoWeeksAgo?: SlotHistory;
}

export function slotKey(sessionType: SessionType, blockOrder: number, itemOrder: number): string {
  return `${sessionType}:${blockOrder}:${itemOrder}`;
}

export function hasEquipment(ex: Pick<ExerciseDef, "equipment">, available: readonly Equipment[]): boolean {
  return ex.equipment.every((e) => e === "none" || available.includes(e));
}

export function levelFor(levels: LevelMap, category: Category): number {
  return levels[category] ?? DEFAULT_LEVEL;
}

function isProgressionCategory(c: Category): boolean {
  return (PROGRESSION_CATEGORIES as readonly Category[]).includes(c);
}

/** Level tiers, from best to most permissive. */
function levelTiers(ex: ExerciseDef, levels: LevelMap): number {
  if (!isProgressionCategory(ex.category)) return 0;
  const l = levelFor(levels, ex.category);
  if (ex.level >= l - 1 && ex.level <= l) return 0;
  if (ex.level <= l + 1) return 1;
  return 2;
}

/** Returns the first non-empty filtered list, or the original list. */
function prefer<T>(items: T[], ...predicates: ((x: T) => boolean)[]): T[] {
  let current = items;
  for (const p of predicates) {
    const next = current.filter(p);
    if (next.length > 0) current = next;
  }
  return current;
}

export function slotCandidates(
  slot: SlotSpec,
  exercises: readonly ExerciseDef[],
  equipment: readonly Equipment[],
): ExerciseDef[] {
  return exercises
    .filter(
      (ex) =>
        slot.categories.includes(ex.category) &&
        (!slot.goal || ex.goals.includes(slot.goal)) &&
        (!slot.slugs || slot.slugs.includes(ex.slug)) &&
        hasEquipment(ex, equipment),
    )
    .sort((a, b) => a.slug.localeCompare(b.slug));
}

interface PickContext {
  rng: Rng;
  levels: LevelMap;
  usedInSession: Set<string>;
  usedInWeek: Set<string>;
  previousAtSlot?: string;
  recent: Set<string>;
}

function pickExercise(candidates: ExerciseDef[], ctx: PickContext): ExerciseDef | null {
  // Hard rule: never twice in the same session.
  const available = candidates.filter((ex) => !ctx.usedInSession.has(ex.slug));
  if (available.length === 0) return null;

  const bestTier = Math.min(...available.map((ex) => levelTiers(ex, ctx.levels)));
  let pool = available.filter((ex) => levelTiers(ex, ctx.levels) === bestTier);
  // Rule: not the same exercise as last week at the same slot (relaxed only if nothing else exists).
  pool = prefer(
    pool,
    (ex) => ex.slug !== ctx.previousAtSlot,
    (ex) => !ctx.recent.has(ex.slug),
    (ex) => !ctx.usedInWeek.has(ex.slug),
  );
  return pickOne(ctx.rng, pool);
}

function blockDurations(spec: BlockSpec, hiit: HiitSettings) {
  return spec.useHiit
    ? { workSec: hiit.workSec, restSec: hiit.restSec }
    : { workSec: spec.workSec ?? 30, restSec: spec.restSec ?? 0 };
}

export function buildRunPlan(spec: RunSpec, cycleWeek: CycleWeek): RunPlan {
  switch (spec.kind) {
    case "vma":
      return buildVmaPlan(cycleWeek, spec);
    case "recovery":
      return buildRecoveryPlan(cycleWeek, spec.baseMin, spec.minutes);
    case "hills":
      return buildHillsPlan(cycleWeek, spec);
    case "long":
      return buildLongRunPlan(cycleWeek, spec.baseMin, spec);
    case "threshold":
      return buildThresholdPlan(cycleWeek, spec.step);
    case "activation":
      return buildActivationPlan(cycleWeek, spec.racePct, spec.racePaceSecPerKm);
    case "race":
      return buildRacePlan(cycleWeek, spec);
  }
}

export function toLookup(exercises: readonly ExerciseDef[]): ExerciseLookup {
  const lookup: ExerciseLookup = {};
  for (const ex of exercises) lookup[ex.slug] = { name: ex.name, unilateral: ex.unilateral };
  return lookup;
}

export function generateWeek(input: GenerateWeekInput): GeneratedWeek {
  const { userId, week, template, exercises, levels, equipment, hiit } = input;
  const seed = weekSeed(userId, week.isoYear, week.isoWeek);
  const rng = createRng(seed);
  const cycleWeek = cycleWeekOf(week);
  const dates = weekDates(week);
  const recent = new Set([
    ...Object.values(input.previousWeek ?? {}),
    ...Object.values(input.twoWeeksAgo ?? {}),
  ]);
  const usedInWeek = new Set<string>();
  const lookup = toLookup(exercises);

  const sessions = [...template]
    .sort((a, b) => a.weekday - b.weekday)
    .map((day): GeneratedSession => {
      const usedInSession = new Set<string>();
      const blocks: GeneratedBlock[] = day.params.blocks.map((spec, blockOrder) => {
        const items: GeneratedItem[] = [];
        spec.slots.forEach((slot, itemOrder) => {
          const key = slotKey(day.sessionType, blockOrder, itemOrder);
          const ex = pickExercise(slotCandidates(slot, exercises, equipment), {
            rng,
            levels,
            usedInSession,
            usedInWeek,
            previousAtSlot: input.previousWeek?.[key],
            recent,
          });
          if (!ex) return; // not enough compatible exercises: the slot is dropped
          usedInSession.add(ex.slug);
          usedInWeek.add(ex.slug);
          items.push({ exerciseSlug: ex.slug, side: ex.unilateral ? "alternate" : null, slotKey: key });
        });
        return {
          kind: spec.kind,
          rounds: spec.rounds ?? 1,
          ...blockDurations(spec, hiit),
          restBetweenRoundsSec: spec.restBetweenRoundsSec ?? 0,
          unilateralMode: spec.unilateralMode ?? "auto",
          items,
        };
      });
      const runPlan = day.params.run ? buildRunPlan(day.params.run, cycleWeek) : null;
      const estimatedMin = estimateMinutes(
        {
          runPlan,
          blocks: blocks.map(
            (b): PlanBlock => ({ ...b, items: b.items.map((i) => ({ exerciseId: i.exerciseSlug, side: i.side })) }),
          ),
        },
        lookup,
      );
      return {
        weekday: day.weekday,
        date: dates[day.weekday - 1],
        sessionType: day.sessionType,
        optional: day.params.optional ?? false,
        estimatedMin,
        runPlan,
        blocks,
      };
    });

  return { isoYear: week.isoYear, isoWeek: week.isoWeek, cycleWeek, seed, sessions };
}

/** Slot history of a generated (or stored) week, used as input for the next one. */
export function slotHistoryOf(sessions: { sessionType: SessionType; blocks: { items: { exerciseSlug: string }[] }[] }[]): SlotHistory {
  const history: SlotHistory = {};
  for (const s of sessions) {
    s.blocks.forEach((b, bi) => b.items.forEach((it, ii) => (history[slotKey(s.sessionType, bi, ii)] = it.exerciseSlug)));
  }
  return history;
}

/**
 * Up to `count` alternatives for a "Changer" button: same category, compatible equipment,
 * not already in the session, closest level first. Deterministic order.
 */
export function suggestAlternatives(
  current: ExerciseDef,
  exercises: readonly ExerciseDef[],
  opts: { equipment: readonly Equipment[]; excludeSlugs: readonly string[]; levels: LevelMap; count?: number },
): ExerciseDef[] {
  const count = opts.count ?? 3;
  const target = isProgressionCategory(current.category) ? levelFor(opts.levels, current.category) : current.level;
  const sameGoal = (ex: ExerciseDef) => ex.goals.some((g) => current.goals.includes(g)) || current.goals.length === 0;
  return exercises
    .filter(
      (ex) =>
        ex.slug !== current.slug &&
        ex.category === current.category &&
        sameGoal(ex) &&
        !opts.excludeSlugs.includes(ex.slug) &&
        hasEquipment(ex, opts.equipment),
    )
    .sort((a, b) => Math.abs(a.level - target) - Math.abs(b.level - target) || a.slug.localeCompare(b.slug))
    .slice(0, count);
}
