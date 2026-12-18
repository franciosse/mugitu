// Race-goal periodization. Without a race in sight the week is "base" (foundation: the regular
// 4-week cycles). When a race is coming, the weeks before it go specific → peak → taper → race,
// and the week after a race is a recovery week. Pure functions, no I/O.
import { isoWeekday, mondayOfIsoWeek, parseDate, getIsoWeek, type IsoWeek } from "./dates";
import type { BlockSpec, DayTemplate, DayTemplateParams, RunSpec } from "./templates";

export type Phase = "base" | "specific" | "peak" | "taper" | "race" | "recovery";

export const PHASE_LABELS: Record<Phase, string> = {
  base: "Fondation",
  specific: "Préparation spécifique",
  peak: "Pic",
  taper: "Affûtage",
  race: "Semaine de course",
  recovery: "Récupération",
};

export interface RaceGoal {
  id: string;
  name: string;
  /** YYYY-MM-DD */
  date: string;
  distanceKm: number;
  targetTimeSec: number | null;
}

export interface PhaseInfo {
  phase: Phase;
  /** Race driving the phase (upcoming race, or the race just run for a recovery week). */
  race: RaceGoal | null;
  /** Weeks until the race week (0 = race week), null without an upcoming race. */
  weeksBefore: number | null;
  /** 0-based position inside the specific phase. */
  specificIndex: number;
  specificLength: number;
}

export interface PhaseWindows {
  specific: number;
  taper: number;
}

/** Length of the preparation phases (in weeks) by race distance. */
export function phaseWindows(distanceKm: number): PhaseWindows {
  if (distanceKm <= 12) return { specific: 5, taper: 1 };
  if (distanceKm <= 25) return { specific: 5, taper: 2 };
  return { specific: 8, taper: 3 };
}

/** Total preparation length: specific + peak + taper weeks before the race week. */
export function preparationWeeks(distanceKm: number): number {
  const w = phaseWindows(distanceKm);
  return w.specific + 1 + w.taper;
}

const WEEK_MS = 7 * 86_400_000;

/** Number of weeks from `week` to the week of `date` (negative if the race is in the past). */
export function weeksUntil(week: IsoWeek, date: string): number {
  const from = parseDate(mondayOfIsoWeek(week)).getTime();
  const to = parseDate(mondayOfIsoWeek(getIsoWeek(date))).getTime();
  return Math.round((to - from) / WEEK_MS);
}

/** Default race intensity (% VMA) by distance, used without a target time. */
export function racePct(distanceKm: number): number {
  if (distanceKm <= 5) return 0.95;
  if (distanceKm <= 10) return 0.9;
  if (distanceKm <= 21.1) return 0.85;
  if (distanceKm <= 30) return 0.82;
  return 0.78;
}

export function racePaceSecPerKm(race: Pick<RaceGoal, "distanceKm" | "targetTimeSec">): number | null {
  return race.targetTimeSec && race.distanceKm > 0 ? race.targetTimeSec / race.distanceKm : null;
}

export function estimateRaceSec(race: Pick<RaceGoal, "distanceKm" | "targetTimeSec">, vmaKmh: number): number {
  const pace = racePaceSecPerKm(race);
  if (pace) return pace * race.distanceKm;
  return (race.distanceKm / (vmaKmh * racePct(race.distanceKm))) * 3600;
}

/** Longest long run of the preparation (peak week), in minutes. */
export function peakLongRunMin(distanceKm: number): number {
  if (distanceKm <= 12) return 75;
  if (distanceKm <= 25) return 105;
  if (distanceKm <= 30) return 120;
  return 150;
}

/** Longest race-pace block inside a long run, in minutes. */
export function maxRacePaceMin(distanceKm: number): number {
  if (distanceKm <= 12) return 20;
  if (distanceKm <= 25) return 30;
  return 45;
}

/** Volume factor of a taper week (`weeksBefore` = 1 is the last week before the race week). */
export function taperFactor(distanceKm: number, weeksBefore: number): number {
  const { taper } = phaseWindows(distanceKm);
  const tables: Record<number, number[]> = { 1: [0.6], 2: [0.5, 0.7], 3: [0.45, 0.6, 0.75] };
  const table = tables[taper];
  return table[Math.max(0, Math.min(table.length - 1, weeksBefore - 1))];
}

export function phaseForWeek(week: IsoWeek, races: readonly RaceGoal[]): PhaseInfo {
  const none = { specificIndex: 0, specificLength: 0 };
  const upcoming = races
    .map((r) => ({ race: r, wb: weeksUntil(week, r.date) }))
    .filter((x) => x.wb >= 0)
    .sort((a, b) => a.race.date.localeCompare(b.race.date));
  const previous = races.find((r) => weeksUntil(week, r.date) === -1) ?? null;

  const next = upcoming[0];
  let info: PhaseInfo = { phase: "base", race: next?.race ?? null, weeksBefore: next?.wb ?? null, ...none };
  if (next) {
    const w = phaseWindows(next.race.distanceKm);
    const wb = next.wb;
    if (wb === 0) info = { ...info, phase: "race" };
    else if (wb <= w.taper) info = { ...info, phase: "taper" };
    else if (wb === w.taper + 1) info = { ...info, phase: "peak" };
    else if (wb <= w.taper + 1 + w.specific) {
      info = { ...info, phase: "specific", specificIndex: w.taper + 1 + w.specific - wb, specificLength: w.specific };
    }
  }
  // The week after a race is a recovery week, unless the next race is already very close.
  if (previous && (info.phase === "base" || info.phase === "specific")) {
    return { phase: "recovery", race: previous, weeksBefore: info.weeksBefore, ...none };
  }
  return info;
}

const round5 = (n: number) => Math.round(n / 5) * 5;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function withRun(params: DayTemplateParams, run: RunSpec): DayTemplateParams {
  return { ...params, run };
}

function lighterBlocks(blocks: BlockSpec[], maxRounds: number): BlockSpec[] {
  return blocks.map((b) => (b.kind === "circuit" && (b.rounds ?? 1) > maxRounds ? { ...b, rounds: maxRounds } : b));
}

export interface AdaptOptions {
  /** Base long-run duration (user setting). */
  baseLongMin: number;
  /** Used only to estimate the race duration. */
  vmaKmh: number;
}

/** Adapts the weekly template to the phase. In the base phase the template is returned unchanged. */
export function adaptTemplate(template: readonly DayTemplate[], info: PhaseInfo, opts: AdaptOptions): DayTemplate[] {
  const race = info.race;
  if (info.phase === "base" || !race) return [...template];

  const pct = racePct(race.distanceKm);
  const pace = racePaceSecPerKm(race);
  const peakLong = Math.max(opts.baseLongMin, peakLongRunMin(race.distanceKm));
  const maxRp = maxRacePaceMin(race.distanceKm);
  const restParams: DayTemplateParams = template.find((d) => d.sessionType === "REST_MOBILITY")?.params ?? {
    optional: true,
    blocks: [],
  };
  const rest = (d: DayTemplate): DayTemplate => ({ weekday: d.weekday, sessionType: "REST_MOBILITY", params: restParams });

  return template.map((day): DayTemplate => {
    const p = day.params;
    const isStrength = day.sessionType === "STRENGTH_UPPER_A" || day.sessionType === "STRENGTH_UPPER_B";

    switch (info.phase) {
      case "specific":
      case "peak": {
        const t = info.phase === "peak" ? 1 : info.specificLength > 1 ? info.specificIndex / (info.specificLength - 1) : 1;
        if (day.sessionType === "RUN_VMA") {
          const threshold = info.phase === "peak" || (info.weeksBefore ?? 0) % 2 === 0;
          const step = info.phase === "peak" ? 3 : Math.floor(info.specificIndex / 2);
          return threshold ? { ...day, params: withRun(p, { kind: "threshold", step }) } : day;
        }
        if (day.sessionType === "RUN_LONG") {
          const start = Math.max(opts.baseLongMin, round5(peakLong * 0.65));
          const minutes =
            info.phase === "peak" ? peakLong : Math.max(opts.baseLongMin, round5(lerp(start, peakLong * 0.9, t)));
          const racePaceMin = info.phase === "peak" ? maxRp : Math.max(10, round5(lerp(10, maxRp * 0.8, t)));
          return {
            ...day,
            params: withRun(p, { kind: "long", minutes, racePaceMin, racePct: pct, racePaceSecPerKm: pace }),
          };
        }
        return day;
      }

      case "taper": {
        const f = taperFactor(race.distanceKm, info.weeksBefore ?? 1);
        if (isStrength) return { ...day, params: { ...p, blocks: lighterBlocks(p.blocks, 2) } };
        switch (day.sessionType) {
          case "RUN_VMA":
            return { ...day, params: withRun(p, { kind: "vma", totalMin: Math.max(8, Math.round(20 * f)), split: false }) };
          case "RUN_HILLS":
            return { ...day, params: withRun(p, { kind: "hills", baseReps: Math.max(4, Math.round(8 * f)) }) };
          case "RUN_RECOVERY_CORE":
            return {
              ...day,
              params: { ...withRun(p, { kind: "recovery", minutes: Math.max(20, round5(35 * f)) }), blocks: lighterBlocks(p.blocks, 1) },
            };
          case "RUN_LONG":
            return {
              ...day,
              params: withRun(p, {
                kind: "long",
                minutes: Math.max(30, round5(peakLong * f)),
                racePaceMin: Math.max(10, round5(maxRp * f * 0.5)),
                racePct: pct,
                racePaceSecPerKm: pace,
              }),
            };
          default:
            return day;
        }
      }

      case "race": {
        const raceDay = isoWeekday(race.date);
        if (day.weekday === raceDay) {
          return {
            weekday: day.weekday,
            sessionType: "RACE",
            params: {
              run: {
                kind: "race",
                name: race.name,
                distanceKm: race.distanceKm,
                racePct: pct,
                racePaceSecPerKm: pace,
                estimatedSec: estimateRaceSec(race, opts.vmaKmh),
              },
              blocks: [],
            },
          };
        }
        if (day.weekday === raceDay - 1 || day.weekday > raceDay) return rest(day);
        if (isStrength) return { ...day, params: { ...p, blocks: lighterBlocks(p.blocks, 2) } };
        switch (day.sessionType) {
          case "RUN_VMA":
            return { ...day, params: withRun(p, { kind: "activation", racePct: pct, racePaceSecPerKm: pace }) };
          case "RUN_HILLS":
          case "RUN_LONG":
            return { ...day, sessionType: "RUN_RECOVERY_CORE", params: { run: { kind: "recovery", minutes: 20 }, blocks: [] } };
          case "RUN_RECOVERY_CORE":
            return {
              ...day,
              params: { ...withRun(p, { kind: "recovery", minutes: 25 }), blocks: lighterBlocks(p.blocks, 1) },
            };
          default:
            return day;
        }
      }

      case "recovery": {
        switch (day.sessionType) {
          case "RUN_VMA":
          case "RUN_HILLS":
            return { ...day, sessionType: "RUN_RECOVERY_CORE", params: { run: { kind: "recovery", minutes: 30 }, blocks: [] } };
          case "RUN_LONG":
            return { ...day, params: withRun(p, { kind: "long", minutes: Math.max(30, round5(opts.baseLongMin * 0.6)) }) };
          default:
            return day;
        }
      }

      default:
        return day;
    }
  });
}
