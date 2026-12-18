import { describe, expect, it } from "vitest";
import { CATEGORIES, EQUIPMENT, GOALS } from "@/lib/domain/types";
import { EXERCISES } from "./exercises";

describe("exercise library", () => {
  it("has at least 40 exercises with unique slugs", () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(40);
    const slugs = EXERCISES.map((e) => e.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    slugs.forEach((s) => expect(s).toMatch(/^[a-z0-9-]+$/));
  });

  it("covers the three goals as specified", () => {
    const count = (g: string) => EXERCISES.filter((e) => (e.goals as string[]).includes(g)).length;
    expect(count("MUSCLE_UP")).toBeGreaterThanOrEqual(15);
    expect(count("HIP_ANKLE_MOBILITY")).toBeGreaterThanOrEqual(15);
    expect(count("POSTURE_BREATHING")).toBeGreaterThanOrEqual(10);
  });

  it.each(EXERCISES.map((e) => [e.slug, e] as const))("%s is well formed", (_slug, e) => {
    expect(e.cues.length).toBeGreaterThanOrEqual(2);
    expect(e.cues.length).toBeLessThanOrEqual(3);
    e.cues.forEach((c) => expect(c.length, c).toBeLessThanOrEqual(60));
    expect(e.breathing.length).toBeGreaterThan(0);
    expect(e.level).toBeGreaterThanOrEqual(1);
    expect(e.level).toBeLessThanOrEqual(5);
    expect(CATEGORIES).toContain(e.category);
    e.goals.forEach((g) => expect(GOALS).toContain(g));
    expect(e.equipment.length).toBeGreaterThan(0);
    e.equipment.forEach((q) => expect(EQUIPMENT).toContain(q));
  });

  it("has enough warm-up movements for a 5 min warm-up", () => {
    expect(EXERCISES.filter((e) => e.category === "warmup").length).toBeGreaterThanOrEqual(10);
  });
});
