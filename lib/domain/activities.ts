// Recorded activities (Garmin / .FIT): matching with planned sessions, interval analysis and
// the VMA suggestion rule (SPEC §7.2). Pure functions, no I/O.
import { todayInTimezone } from "./dates";
import type { RunPlan } from "./run";
import { isRunSession, type SessionType } from "./types";

export interface ActivityLap {
  /** ISO timestamp (UTC). */
  startAt: string;
  durationSec: number;
  distanceM: number;
  avgHr: number | null;
  /** FIT lap intensity when the watch ran a structured workout (active, rest, warmup…). */
  intensity: string | null;
}

export interface ParsedActivity {
  /** ISO timestamp (UTC). */
  startAt: string;
  sport: string;
  subSport: string | null;
  distanceM: number;
  durationSec: number;
  avgHr: number | null;
  maxHr: number | null;
  laps: ActivityLap[];
}

export function isRunningActivity(a: Pick<ParsedActivity, "sport">): boolean {
  return a.sport === "running";
}

/** Local calendar date of an activity in the user's timezone. */
export function activityLocalDate(startAt: string, timeZone: string): string {
  return todayInTimezone(new Date(startAt), timeZone);
}

export interface SessionCandidate {
  id: string;
  date: string;
  sessionType: SessionType;
  status: "planned" | "done" | "skipped";
}

const STATUS_PRIORITY = { planned: 0, done: 1, skipped: 2 } as const;

/** The planned running session of the same local day, if any. */
export function matchSession(
  activity: Pick<ParsedActivity, "startAt" | "sport">,
  candidates: readonly SessionCandidate[],
  timeZone: string,
): string | null {
  if (!isRunningActivity(activity)) return null;
  const date = activityLocalDate(activity.startAt, timeZone);
  const sameDay = candidates
    .filter((c) => c.date === date && isRunSession(c.sessionType))
    .sort((a, b) => STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status]);
  return sameDay[0]?.id ?? null;
}

export interface RepComparison {
  index: number;
  durationSec: number;
  distanceM: number;
  targetSpeedKmh: number;
  actualSpeedKmh: number;
  /** actual / target − 1 (positive = faster than planned). */
  deltaPct: number;
  avgHr: number | null;
}

export interface IntervalAnalysis {
  kind: "intervals" | "threshold";
  workSec: number;
  plannedReps: number;
  reps: RepComparison[];
  medianDeltaPct: number;
  meanHr: number | null;
  /** HR of the last third of reps vs the first third (cardiac drift), null without HR. */
  hrDriftPct: number | null;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export const MIN_REPS_FOR_ANALYSIS = 3;

/**
 * Compares the work laps of a recorded run with the planned intervals.
 * Needs one lap per repetition (watch workout or manual lap button); returns null otherwise.
 */
export function analyzeIntervals(plan: RunPlan | null, laps: readonly ActivityLap[], vmaKmh: number): IntervalAnalysis | null {
  if (!plan) return null;
  const steps = plan.steps.filter((s) => (s.kind === "intervals" || s.kind === "threshold") && s.reps && s.workSec);
  if (steps.length === 0) return null;
  const step = steps[0];
  const workSec = step.workSec!;
  const plannedReps = steps.filter((s) => s.workSec === workSec).reduce((t, s) => t + (s.reps ?? 0), 0);
  const targetSpeed = step.fixedPaceSecPerKm ? 3600 / step.fixedPaceSecPerKm : vmaKmh * ((step.pct.pctMin + step.pct.pctMax) / 2);
  const tolerance = Math.max(3, workSec * 0.2);

  const work = laps
    .filter((l) => l.durationSec > 0 && l.distanceM > 0 && Math.abs(l.durationSec - workSec) <= tolerance)
    .filter((l) => l.intensity === null || l.intensity === "active" || l.intensity === "interval")
    // Exclude recovery laps of the same duration (30/30…): they are far below the target speed.
    .filter((l) => (l.distanceM / l.durationSec) * 3.6 >= targetSpeed * 0.75)
    .slice(0, plannedReps);
  if (work.length < MIN_REPS_FOR_ANALYSIS) return null;

  const reps: RepComparison[] = work.map((l, i) => {
    const actual = (l.distanceM / l.durationSec) * 3.6;
    return {
      index: i + 1,
      durationSec: l.durationSec,
      distanceM: l.distanceM,
      targetSpeedKmh: targetSpeed,
      actualSpeedKmh: actual,
      deltaPct: actual / targetSpeed - 1,
      avgHr: l.avgHr,
    };
  });
  const hrs = reps.map((r) => r.avgHr).filter((h): h is number => h !== null);
  let hrDriftPct: number | null = null;
  if (hrs.length >= 3) {
    const third = Math.max(1, Math.floor(hrs.length / 3));
    hrDriftPct = mean(hrs.slice(-third)) / mean(hrs.slice(0, third)) - 1;
  }
  return {
    kind: step.kind === "threshold" ? "threshold" : "intervals",
    workSec,
    plannedReps,
    reps,
    medianDeltaPct: median(reps.map((r) => r.deltaPct)),
    meanHr: hrs.length ? Math.round(mean(hrs)) : null,
    hrDriftPct,
  };
}

export interface AnalyzedSession {
  date: string;
  medianDeltaPct: number;
  meanHr: number | null;
  hrDriftPct: number | null;
}

export interface VmaSuggestion {
  suggestedVma: number;
  reason: string;
}

export const FASTER_THRESHOLD = 0.03;
export const VMA_STEP = 0.5;
const MAX_HR_SHARE = 0.95;
const MAX_HR_DRIFT = 0.05;

/** "FC maîtrisée": no strong cardiac drift and, if HRmax is known, mean rep HR below 95 % HRmax. */
export function isHrControlled(s: Pick<AnalyzedSession, "meanHr" | "hrDriftPct">, hrMax: number | null): boolean {
  if (s.hrDriftPct !== null && s.hrDriftPct > MAX_HR_DRIFT) return false;
  if (hrMax && s.meanHr !== null && s.meanHr > hrMax * MAX_HR_SHARE) return false;
  return true;
}

/**
 * SPEC §7.2: intervals repeatedly run > 3 % faster than the target with a controlled HR → suggest +0.5 km/h.
 * "Repeatedly" = at least 2 of the last 3 analysed sessions. Never applied automatically.
 */
export function suggestVma(input: {
  currentVma: number;
  /** Chronological, already restricted to sessions after the last decided suggestion. */
  sessions: readonly AnalyzedSession[];
  hrMax: number | null;
}): VmaSuggestion | null {
  const recent = [...input.sessions].sort((a, b) => a.date.localeCompare(b.date)).slice(-3);
  const qualifying = recent.filter((s) => s.medianDeltaPct > FASTER_THRESHOLD && isHrControlled(s, input.hrMax));
  if (qualifying.length < 2) return null;
  const avg = Math.round(mean(qualifying.map((s) => s.medianDeltaPct)) * 1000) / 10;
  return {
    suggestedVma: Math.round((input.currentVma + VMA_STEP) * 10) / 10,
    reason: `${qualifying.length} séances de fractionné sur les ${recent.length} dernières courues en moyenne ${String(avg).replace(".", ",")} % plus vite que la cible, avec une FC maîtrisée.`,
  };
}
