import { describe, expect, it } from "vitest";
import { computeLevelChanges, MUSCLE_UP_MILESTONES, sessionVerdict, type SessionFeedback } from "./progression";

const day = (n: number) => new Date(Date.UTC(2026, 11, n));

function fb(n: number, ratings: SessionFeedback["ratings"]): SessionFeedback {
  return { completedAt: day(n), ratings };
}

describe("progression", () => {
  it("computes a session verdict per category", () => {
    expect(sessionVerdict([])).toBeNull();
    expect(sessionVerdict(["easy", "easy"])).toBe("easy");
    expect(sessionVerdict(["easy", "ok"])).toBe("ok");
    expect(sessionVerdict(["easy", "hard"])).toBe("hard");
  });

  it("levels up after 2 consecutive 'too easy' sessions", () => {
    const changes = computeLevelChanges({ pull: 2 }, [
      fb(1, [{ category: "pull", rating: "easy" }]),
      fb(4, [{ category: "pull", rating: "easy" }, { category: "pull", rating: "easy" }]),
    ]);
    expect(changes).toEqual([{ category: "pull", from: 2, to: 3, reason: expect.any(String) }]);
  });

  it("levels down after 2 consecutive 'too hard' sessions", () => {
    const changes = computeLevelChanges({ push: 3 }, [
      fb(4, [{ category: "push", rating: "hard" }]),
      fb(1, [{ category: "push", rating: "hard" }]), // order-independent input
    ]);
    expect(changes).toEqual([{ category: "push", from: 3, to: 2, reason: expect.any(String) }]);
  });

  it("requires the two sessions to be consecutive for that category", () => {
    const changes = computeLevelChanges({ pull: 2 }, [
      fb(1, [{ category: "pull", rating: "easy" }]),
      fb(2, [{ category: "pull", rating: "ok" }]),
      fb(3, [{ category: "pull", rating: "easy" }]),
    ]);
    expect(changes).toEqual([]);
  });

  it("ignores sessions without the category in between", () => {
    const changes = computeLevelChanges({}, [
      fb(1, [{ category: "core", rating: "easy" }]),
      fb(2, [{ category: "pull", rating: "hard" }]),
      fb(3, [{ category: "core", rating: "easy" }]),
    ]);
    expect(changes).toEqual([{ category: "core", from: 2, to: 3, reason: expect.any(String) }]);
  });

  it("bounds levels to 1–5", () => {
    const easy = [fb(1, [{ category: "pull", rating: "easy" }]), fb(2, [{ category: "pull", rating: "easy" }])];
    const hard = [fb(1, [{ category: "pull", rating: "hard" }]), fb(2, [{ category: "pull", rating: "hard" }])];
    expect(computeLevelChanges({ pull: 5 }, easy)).toEqual([]);
    expect(computeLevelChanges({ pull: 1 }, hard)).toEqual([]);
  });

  it("only counts sessions after the last level change", () => {
    const history = [
      fb(1, [{ category: "pull", rating: "easy" }]),
      fb(2, [{ category: "pull", rating: "easy" }]),
      fb(5, [{ category: "pull", rating: "easy" }]),
    ];
    expect(computeLevelChanges({ pull: 3 }, history, { pull: day(3) })).toEqual([]);
    expect(computeLevelChanges({ pull: 3 }, history, { pull: day(1) })).toHaveLength(1);
  });

  it("ignores non-progression categories", () => {
    const history = [fb(1, [{ category: "warmup", rating: "easy" }]), fb(2, [{ category: "warmup", rating: "easy" }])];
    expect(computeLevelChanges({}, history)).toEqual([]);
  });

  it("lists unique muscle-up milestones", () => {
    const keys = MUSCLE_UP_MILESTONES.map((m) => m.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.at(-1)).toBe("muscle-up");
  });
});
