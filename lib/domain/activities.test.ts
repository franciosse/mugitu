import { describe, expect, it } from "vitest";
import {
  activityLocalDate,
  analyzeIntervals,
  isHrControlled,
  matchSession,
  suggestVma,
  type ActivityLap,
  type AnalyzedSession,
  type SessionCandidate,
} from "./activities";
import { buildLongRunPlan, buildThresholdPlan, buildVmaPlan } from "./run";

const lap = (durationSec: number, distanceM: number, avgHr: number | null = null, intensity: string | null = null): ActivityLap => ({
  startAt: "2026-12-15T07:30:00.000Z",
  durationSec,
  distanceM,
  avgHr,
  intensity,
});

describe("matching", () => {
  const candidates: SessionCandidate[] = [
    { id: "strength", date: "2026-12-14", sessionType: "STRENGTH_UPPER_A", status: "planned" },
    { id: "vma", date: "2026-12-15", sessionType: "RUN_VMA", status: "planned" },
    { id: "long", date: "2026-12-20", sessionType: "RUN_LONG", status: "skipped" },
  ];

  it("uses the local date of the activity", () => {
    expect(activityLocalDate("2026-12-14T23:30:00Z", "Europe/Paris")).toBe("2026-12-15");
    expect(matchSession({ startAt: "2026-12-14T23:30:00Z", sport: "running" }, candidates, "Europe/Paris")).toBe("vma");
    expect(matchSession({ startAt: "2026-12-14T23:30:00Z", sport: "running" }, candidates, "UTC")).toBeNull();
  });

  it("only matches running activities with running sessions", () => {
    expect(matchSession({ startAt: "2026-12-15T08:00:00Z", sport: "cycling" }, candidates, "UTC")).toBeNull();
    expect(matchSession({ startAt: "2026-12-14T08:00:00Z", sport: "running" }, candidates, "UTC")).toBeNull();
    expect(matchSession({ startAt: "2026-12-20T08:00:00Z", sport: "running" }, candidates, "UTC")).toBe("long");
  });

  it("prefers a planned session over a done one the same day", () => {
    const two: SessionCandidate[] = [
      { id: "done", date: "2026-12-16", sessionType: "RUN_RECOVERY_CORE", status: "done" },
      { id: "planned", date: "2026-12-16", sessionType: "RACE", status: "planned" },
    ];
    expect(matchSession({ startAt: "2026-12-16T08:00:00Z", sport: "running" }, two, "UTC")).toBe("planned");
  });
});

describe("analyzeIntervals", () => {
  // VMA 16, week 2: 30/30 at 100–105 % → target 16.4 km/h (mid) → ~136.7 m per 30 s.
  const plan = buildVmaPlan(2);

  it("compares work laps with the target and ignores warm-up / recovery laps", () => {
    const laps = [
      lap(900, 2600, 130), // warm-up
      ...Array.from({ length: 6 }, (_, i) => [lap(30, 145, 160 + i), lap(30, 65, 150)]).flat(),
      lap(480, 1300, 128),
    ];
    const a = analyzeIntervals(plan, laps, 16)!;
    expect(a.kind).toBe("intervals");
    expect(a.plannedReps).toBe(20);
    expect(a.reps).toHaveLength(6);
    expect(a.reps[0].targetSpeedKmh).toBeCloseTo(16.4);
    expect(a.reps[0].actualSpeedKmh).toBeCloseTo(17.4);
    expect(a.medianDeltaPct).toBeCloseTo(17.4 / 16.4 - 1);
    expect(a.meanHr).toBe(163);
    expect(a.hrDriftPct).toBeCloseTo((164.5 / 160.5) - 1);
  });

  it("uses lap intensity when the watch ran a workout", () => {
    const laps = Array.from({ length: 5 }, () => [lap(30, 140, null, "active"), lap(30, 138, null, "rest")]).flat();
    expect(analyzeIntervals(plan, laps, 16)!.reps).toHaveLength(5);
  });

  it("needs at least 3 matching laps (auto-lap per km is not enough)", () => {
    const kmLaps = Array.from({ length: 8 }, () => lap(300, 1000));
    expect(analyzeIntervals(plan, kmLaps, 16)).toBeNull();
    expect(analyzeIntervals(buildLongRunPlan(1), kmLaps, 16)).toBeNull();
    expect(analyzeIntervals(null, kmLaps, 16)).toBeNull();
  });

  it("analyses threshold reps and fixed race pace targets", () => {
    const t = buildThresholdPlan(1, 1); // 3 × 8 min at 85–88 %
    const laps = [lap(480, 1800, 165), lap(120, 300), lap(480, 1810, 167), lap(120, 300), lap(480, 1795, 170)];
    const a = analyzeIntervals(t, laps, 16)!;
    expect(a.kind).toBe("threshold");
    expect(a.reps).toHaveLength(3);
    expect(a.reps[0].targetSpeedKmh).toBeCloseTo(16 * 0.865);
  });
});

describe("VMA suggestion", () => {
  const s = (date: string, delta: number, meanHr: number | null = 170, hrDriftPct: number | null = 0.02): AnalyzedSession => ({
    date,
    medianDeltaPct: delta,
    meanHr,
    hrDriftPct,
  });

  it("checks that HR is controlled", () => {
    expect(isHrControlled({ meanHr: 170, hrDriftPct: 0.02 }, 190)).toBe(true);
    expect(isHrControlled({ meanHr: 185, hrDriftPct: 0.02 }, 190)).toBe(false);
    expect(isHrControlled({ meanHr: 170, hrDriftPct: 0.08 }, null)).toBe(false);
    expect(isHrControlled({ meanHr: null, hrDriftPct: null }, null)).toBe(true);
  });

  it("suggests +0.5 km/h after repeated faster reps with a controlled HR", () => {
    const res = suggestVma({ currentVma: 16, hrMax: 190, sessions: [s("2027-01-05", 0.05), s("2027-01-12", 0.01), s("2027-01-19", 0.04)] });
    expect(res?.suggestedVma).toBe(16.5);
    expect(res?.reason).toContain("2 séances");
  });

  it("does not suggest after a single fast session, or with HR drifting", () => {
    expect(suggestVma({ currentVma: 16, hrMax: null, sessions: [s("2027-01-05", 0.06)] })).toBeNull();
    expect(
      suggestVma({ currentVma: 16, hrMax: null, sessions: [s("2027-01-05", 0.05, 170, 0.09), s("2027-01-12", 0.05, 170, 0.1)] }),
    ).toBeNull();
    expect(suggestVma({ currentVma: 16, hrMax: 180, sessions: [s("2027-01-05", 0.05, 178), s("2027-01-12", 0.05, 176)] })).toBeNull();
    // Exactly 3 % is not "more than 3 %".
    expect(suggestVma({ currentVma: 16, hrMax: null, sessions: [s("2027-01-05", 0.03), s("2027-01-12", 0.03)] })).toBeNull();
  });

  it("only looks at the 3 most recent sessions", () => {
    const old = [s("2026-11-01", 0.08), s("2026-11-08", 0.08)];
    const recent = [s("2027-01-05", 0), s("2027-01-12", 0.01), s("2027-01-19", 0.06)];
    expect(suggestVma({ currentVma: 15, hrMax: null, sessions: [...recent, ...old] })).toBeNull();
  });
});
