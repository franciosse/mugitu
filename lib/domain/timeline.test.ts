import { describe, expect, it } from "vitest";
import { buildVmaPlan } from "./run";
import {
  buildTimeline,
  estimateMinutes,
  locateStep,
  totalDurationSec,
  workParts,
  type ExerciseLookup,
  type PlanBlock,
} from "./timeline";

const lookup: ExerciseLookup = {
  a: { name: "A", unilateral: false },
  b: { name: "B", unilateral: false },
  c: { name: "C", unilateral: true },
};

function circuit(overrides: Partial<PlanBlock> = {}): PlanBlock {
  return {
    kind: "circuit",
    rounds: 3,
    workSec: 30,
    restSec: 30,
    restBetweenRoundsSec: 60,
    items: [
      { exerciseId: "a", side: null },
      { exerciseId: "b", side: null },
    ],
    ...overrides,
  };
}

describe("timeline", () => {
  it("expands rounds into work / rest steps with a transition first", () => {
    const steps = buildTimeline({ blocks: [circuit()] }, lookup);
    expect(steps.map((s) => s.kind)).toEqual([
      "transition",
      "work", "rest", "work", "rest", // round 1, rest between rounds
      "work", "rest", "work", "rest", // round 2
      "work", "rest", "work",         // round 3: no trailing rest
    ]);
    expect(steps[4].durationSec).toBe(60);
    expect(steps[4].label).toBe("Repos entre les tours");
    expect(steps[2].label).toBe("Repos");
    expect(steps[2].durationSec).toBe(30);
  });

  it("annotates progress and next exercise", () => {
    const steps = buildTimeline({ blocks: [circuit()] }, lookup);
    const work = steps.filter((s) => s.kind === "work");
    expect(work[3]).toMatchObject({ round: 2, totalRounds: 3, position: 2, totalPositions: 2, label: "B" });
    expect(steps[2]).toMatchObject({ nextExerciseId: "b", nextLabel: "B" });
    expect(steps[4]).toMatchObject({ nextExerciseId: "a" }); // wraps to next round
    expect(steps[0]).toMatchObject({ kind: "transition", label: "Circuit principal", nextExerciseId: "a" });
  });

  it("uses parameters, not constants, for durations", () => {
    const steps = buildTimeline({ blocks: [circuit({ workSec: 40, restSec: 20, rounds: 1 })] }, lookup, {
      transitionSec: 0,
    });
    expect(steps.map((s) => s.durationSec)).toEqual([40, 20, 40]);
  });

  it("splits unilateral exercises in 2 halves when rounds are odd", () => {
    const steps = buildTimeline(
      { blocks: [circuit({ rounds: 1, items: [{ exerciseId: "c", side: "alternate" }] })] },
      lookup,
      { transitionSec: 0 },
    );
    expect(steps.map((s) => [s.side, s.durationSec])).toEqual([
      ["left", 15],
      ["right", 15],
    ]);
    expect(steps[0].label).toBe("C — côté gauche");
  });

  it("alternates sides across rounds when rounds are even", () => {
    const steps = buildTimeline(
      { blocks: [circuit({ rounds: 2, restBetweenRoundsSec: 0, items: [{ exerciseId: "c", side: "alternate" }] })] },
      lookup,
      { transitionSec: 0 },
    );
    expect(steps.filter((s) => s.kind === "work").map((s) => s.side)).toEqual(["left", "right"]);
    expect(steps[1]).toMatchObject({ kind: "rest", durationSec: 30 }); // falls back to restSec
  });

  it("does both sides in full in perSide mode, and honours fixed sides", () => {
    expect(workParts({ exerciseId: "c", side: "alternate" }, true, 45, 1, 1, "perSide")).toEqual([
      { durationSec: 45, side: "left" },
      { durationSec: 45, side: "right" },
    ]);
    expect(workParts({ exerciseId: "c", side: "right" }, true, 30, 1, 3)).toEqual([{ durationSec: 30, side: "right" }]);
    expect(workParts({ exerciseId: "c", side: null }, true, 31, 1, 3)).toEqual([
      { durationSec: 16, side: "left" },
      { durationSec: 15, side: "right" },
    ]);
  });

  it("skips empty blocks and zero rests", () => {
    const steps = buildTimeline(
      {
        blocks: [
          { ...circuit(), items: [] },
          { kind: "warmup", rounds: 1, workSec: 30, restSec: 0, restBetweenRoundsSec: 0, items: [{ exerciseId: "a", side: null }, { exerciseId: "b", side: null }] },
        ],
      },
      lookup,
    );
    expect(steps.map((s) => s.kind)).toEqual(["transition", "work", "work"]);
    expect(steps[1].blockIndex).toBe(1);
  });

  it("expands run plans with pace targets", () => {
    const steps = buildTimeline({ blocks: [], runPlan: buildVmaPlan(2) }, lookup);
    const efforts = steps.filter((s) => s.kind === "work" && s.label.startsWith("Effort"));
    expect(efforts).toHaveLength(20);
    expect(efforts[0].run).toEqual({ pct: { pctMin: 1, pctMax: 1.05 }, showDistance: true });
    expect(steps.find((s) => s.kind === "rest")?.run).toBeUndefined(); // strides: walk back
    const recoveries = steps.filter((s) => s.kind === "rest" && s.label.startsWith("Trot"));
    expect(recoveries[0].run?.pct).toEqual({ pctMin: 0.5, pctMax: 0.5 });
    // 15 warm-up + 3 strides + 20 + 2.5 set rest + 8 cool-down, minus the last recovery of each set (2×30 s) and of strides (40 s)
    expect(totalDurationSec(steps)).toBe(15 * 60 + 180 - 40 + 1200 - 60 + 150 + 8 * 60);
  });

  it("estimates a strength session at ~30–35 min", () => {
    const items = (n: number) => Array.from({ length: n }, () => ({ exerciseId: "a", side: null }));
    const minutes = estimateMinutes(
      {
        blocks: [
          { kind: "warmup", rounds: 1, workSec: 30, restSec: 0, restBetweenRoundsSec: 0, items: items(10) },
          { kind: "breathing", rounds: 1, workSec: 120, restSec: 0, restBetweenRoundsSec: 0, items: items(1) },
          circuit({ items: items(5) }),
          circuit({ rounds: 1, items: items(5) }),
          { kind: "cooldown", rounds: 1, workSec: 90, restSec: 0, restBetweenRoundsSec: 0, items: items(1) },
        ],
      },
      lookup,
    );
    expect(minutes).toBeGreaterThanOrEqual(28);
    expect(minutes).toBeLessThanOrEqual(36);
  });

  it("locates the current step from elapsed time", () => {
    const steps = buildTimeline({ blocks: [circuit({ rounds: 1 })] }, lookup, { transitionSec: 10 });
    // durations: 10, 30, 30, 30
    expect(locateStep(steps, 0, 0)).toEqual({ index: 0, remainingSec: 10, finished: false });
    expect(locateStep(steps, 0, 25)).toEqual({ index: 1, remainingSec: 15, finished: false });
    expect(locateStep(steps, 1, 30)).toEqual({ index: 2, remainingSec: 30, finished: false });
    expect(locateStep(steps, 0, 1000)).toMatchObject({ index: 3, finished: true });
  });
});
