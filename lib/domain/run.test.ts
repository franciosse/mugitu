import { describe, expect, it } from "vitest";
import {
  buildActivationPlan,
  buildHillsPlan,
  buildRacePlan,
  buildThresholdPlan,
  buildLongRunPlan,
  buildRecoveryPlan,
  buildVmaPlan,
  hillReps,
  INTERVAL_FORMATS,
  longRunMin,
  recoveryRunMin,
  runPlanDurationSec,
} from "./run";

describe("run plans", () => {
  it("rotates 15/15 → 30/30 → 45/45 → 1/1 over the cycle", () => {
    expect([1, 2, 3, 4].map((w) => INTERVAL_FORMATS[w as 1 | 2 | 3 | 4].workSec)).toEqual([15, 30, 45, 60]);
    expect(INTERVAL_FORMATS[1].pct).toEqual({ pctMin: 1.05, pctMax: 1.1 });
    expect(INTERVAL_FORMATS[4].pct).toEqual({ pctMin: 0.95, pctMax: 0.95 });
    expect(INTERVAL_FORMATS[1].recoverPct).toBeNull();
  });

  it("builds 20 min of intervals split in two sets by default", () => {
    const plan = buildVmaPlan(2);
    const intervals = plan.steps.filter((s) => s.kind === "intervals");
    expect(intervals).toHaveLength(2);
    expect(intervals.every((s) => s.reps === 10 && s.workSec === 30)).toBe(true);
    expect(intervals.reduce((t, s) => t + s.durationSec, 0)).toBe(20 * 60);
    expect(plan.steps[0].durationSec).toBe(15 * 60); // warm-up
    expect(plan.steps.at(-1)?.kind).toBe("cooldown");
  });

  it("supports a single block and the pyramid option", () => {
    const single = buildVmaPlan(1, { split: false });
    expect(single.steps.filter((s) => s.kind === "intervals")).toHaveLength(1);
    expect(single.steps.find((s) => s.kind === "intervals")?.reps).toBe(40);

    const pyramid = buildVmaPlan(3, { pyramid: true });
    const formats = pyramid.steps.filter((s) => s.kind === "intervals").map((s) => s.workSec);
    expect(formats).toEqual([15, 30, 45, 60]);
  });

  it("progresses hills +1 rep per week and resets each cycle", () => {
    expect([1, 2, 3, 4].map((w) => hillReps(w as 1 | 2 | 3 | 4))).toEqual([8, 9, 10, 11]);
    const plan = buildHillsPlan(3, { baseReps: 8, workSec: 20 });
    const hills = plan.steps.find((s) => s.kind === "hills");
    expect(hills?.reps).toBe(10);
    expect(hills?.workSec).toBe(20);
  });

  it("progresses the long run +5 min per week then deloads 20 %", () => {
    expect([1, 2, 3, 4].map((w) => longRunMin(w as 1 | 2 | 3 | 4))).toEqual([60, 65, 70, 55]);
    expect(longRunMin(2, 90)).toBe(95);
    expect(runPlanDurationSec(buildLongRunPlan(1))).toBe(3600);
  });

  it("keeps the recovery jog between 30 and 45 min", () => {
    const mins = [1, 2, 3, 4].map((w) => recoveryRunMin(w as 1 | 2 | 3 | 4));
    expect(mins).toEqual([30, 35, 40, 30]);
    expect(runPlanDurationSec(buildRecoveryPlan(2))).toBe(35 * 60);
  });

  it("adds a race-pace block at the end of a prepared long run", () => {
    const plan = buildLongRunPlan(1, 60, { minutes: 90, racePaceMin: 25, racePct: 0.85, racePaceSecPerKm: 315 });
    expect(plan.steps.map((s) => s.durationSec / 60)).toEqual([65, 25]);
    expect(plan.steps[1]).toMatchObject({ fixedPaceSecPerKm: 315, pct: { pctMin: 0.85, pctMax: 0.85 } });
    expect(runPlanDurationSec(plan)).toBe(90 * 60);
    // Never more race pace than the run allows (15 min easy kept).
    expect(buildLongRunPlan(1, 60, { minutes: 30, racePaceMin: 30, racePct: 0.85 }).steps[1].durationSec).toBe(15 * 60);
  });

  it("progresses threshold sessions and clamps the step", () => {
    const first = buildThresholdPlan(1, 0).steps.find((s) => s.kind === "threshold")!;
    expect(first).toMatchObject({ reps: 2, workSec: 480, recoverSec: 120 });
    const last = buildThresholdPlan(1, 99).steps.find((s) => s.kind === "threshold")!;
    expect(last).toMatchObject({ reps: 3, workSec: 600 });
  });

  it("builds race-week activation and race day plans", () => {
    const act = buildActivationPlan(2, 0.85, 315);
    expect(act.steps[1]).toMatchObject({ reps: 4, workSec: 60, fixedPaceSecPerKm: 315 });
    const race = buildRacePlan(2, { name: "Semi", distanceKm: 21.1, racePct: 0.85, estimatedSec: 6000 });
    expect(race.steps.at(-1)).toMatchObject({ kind: "race", durationSec: 6000, label: "Semi — 21,1 km" });
  });
});
