import { describe, expect, it } from "vitest";
import { EXERCISES } from "@/lib/db/seed/exercises";
import { shiftWeek } from "./dates";
import {
  generateWeek,
  hasEquipment,
  slotCandidates,
  slotHistoryOf,
  slotKey,
  suggestAlternatives,
  type GenerateWeekInput,
} from "./generator";
import { DEFAULT_WEEK_TEMPLATE } from "./templates";
import { DEFAULT_EQUIPMENT, type ExerciseDef } from "./types";

const bySlug = new Map(EXERCISES.map((e) => [e.slug, e]));

function input(overrides: Partial<GenerateWeekInput> = {}): GenerateWeekInput {
  return {
    userId: "user-1",
    week: { isoYear: 2026, isoWeek: 51 },
    template: DEFAULT_WEEK_TEMPLATE,
    exercises: EXERCISES,
    levels: {},
    equipment: DEFAULT_EQUIPMENT,
    hiit: { workSec: 30, restSec: 30 },
    ...overrides,
  };
}

function slugsOf(week: ReturnType<typeof generateWeek>, sessionType: string): string[] {
  const s = week.sessions.find((x) => x.sessionType === sessionType)!;
  return s.blocks.flatMap((b) => b.items.map((i) => i.exerciseSlug));
}

describe("generateWeek", () => {
  it("is deterministic for the same user and week", () => {
    expect(generateWeek(input())).toEqual(generateWeek(input()));
  });

  it("varies with the user and the week", () => {
    const a = generateWeek(input());
    const b = generateWeek(input({ userId: "user-2" }));
    const c = generateWeek(input({ week: { isoYear: 2026, isoWeek: 52 } }));
    expect(a.seed).not.toBe(b.seed);
    expect(slugsOf(a, "STRENGTH_UPPER_A")).not.toEqual(slugsOf(c, "STRENGTH_UPPER_A"));
  });

  it("follows the weekly template Monday → Sunday with dates", () => {
    const w = generateWeek(input());
    expect(w.sessions.map((s) => s.sessionType)).toEqual([
      "STRENGTH_UPPER_A",
      "RUN_VMA",
      "RUN_RECOVERY_CORE",
      "STRENGTH_UPPER_B",
      "RUN_HILLS",
      "REST_MOBILITY",
      "RUN_LONG",
    ]);
    expect(w.sessions[0].date).toBe("2026-12-14");
    expect(w.sessions[6].date).toBe("2026-12-20");
    expect(w.sessions[5].optional).toBe(true);
    expect(w.sessions[1].runPlan?.kind).toBe("vma");
    expect(w.sessions[2].runPlan?.kind).toBe("recovery");
    expect(w.sessions[0].runPlan).toBeNull();
  });

  it("builds the strength circuit: 3 MUSCLE_UP + 1 posture + 1 legs, 3 rounds", () => {
    const w = generateWeek(input());
    const circuit = w.sessions[0].blocks.find((b) => b.kind === "circuit")!;
    expect(circuit.rounds).toBe(3);
    expect(circuit.restBetweenRoundsSec).toBe(60);
    const exs = circuit.items.map((i) => bySlug.get(i.exerciseSlug)!);
    expect(exs).toHaveLength(5);
    expect(exs.slice(0, 3).every((e) => e.goals.includes("MUSCLE_UP"))).toBe(true);
    expect(exs.map((e) => e.category)).toEqual(["pull", "pull", "push", "core", "legs"]);
    const b = w.sessions[3].blocks.find((x) => x.kind === "circuit")!;
    expect(b.items.map((i) => bySlug.get(i.exerciseSlug)!.category)).toEqual(["push", "push", "pull", "core", "legs"]);
  });

  it("targets a 30–35 min strength session", () => {
    const w = generateWeek(input());
    expect(w.sessions[0].estimatedMin).toBeGreaterThanOrEqual(30);
    expect(w.sessions[0].estimatedMin).toBeLessThanOrEqual(35);
  });

  it("keeps the optional Saturday mobility flow between 15 and 20 min", () => {
    const sat = generateWeek(input()).sessions[5];
    expect(sat.sessionType).toBe("REST_MOBILITY");
    expect(sat.estimatedMin).toBeGreaterThanOrEqual(15);
    expect(sat.estimatedMin).toBeLessThanOrEqual(20);
  });

  it("never repeats an exercise within a session", () => {
    const w = generateWeek(input());
    for (const s of w.sessions) {
      const slugs = s.blocks.flatMap((b) => b.items.map((i) => i.exerciseSlug));
      expect(new Set(slugs).size).toBe(slugs.length);
    }
  });

  it("uses HIIT durations from settings, not constants", () => {
    const w = generateWeek(input({ hiit: { workSec: 40, restSec: 20 } }));
    const circuit = w.sessions[0].blocks.find((b) => b.kind === "circuit")!;
    expect(circuit).toMatchObject({ workSec: 40, restSec: 20 });
    const warmup = w.sessions[0].blocks.find((b) => b.kind === "warmup")!;
    expect(warmup).toMatchObject({ workSec: 30, restSec: 0 });
  });

  it("never reuses last week's exercise at the same slot over many weeks", () => {
    let week = { isoYear: 2026, isoWeek: 1 };
    let previous = generateWeek(input({ week }));
    for (let i = 0; i < 30; i++) {
      week = shiftWeek(week, 1);
      const prevHistory = slotHistoryOf(previous.sessions.map((s) => ({ ...s, blocks: s.blocks })));
      const next = generateWeek(input({ week, previousWeek: prevHistory }));
      const history = slotHistoryOf(next.sessions);
      for (const [key, slug] of Object.entries(history)) {
        // Fixed breathing / cool-down slots have a single possible candidate: repeats allowed.
        if (key.startsWith("STRENGTH") && (key.endsWith(":1:0") || key.endsWith(":4:0"))) continue;
        expect(prevHistory[key], `${key} repeated ${slug}`).not.toBe(slug);
      }
      previous = next;
    }
  });

  it("respects available equipment", () => {
    const w = generateWeek(input({ equipment: ["none", "mat", "bar"] }));
    for (const s of w.sessions) {
      for (const b of s.blocks) {
        for (const it of b.items) {
          const ex = bySlug.get(it.exerciseSlug)!;
          expect(ex.equipment.every((e) => ["none", "mat", "bar"].includes(e)), ex.slug).toBe(true);
        }
      }
    }
  });

  it("picks exercises matching the user's level when possible", () => {
    const w = generateWeek(input({ levels: { pull: 4, push: 4 } }));
    const circuit = w.sessions[0].blocks.find((b) => b.kind === "circuit")!;
    const levels = circuit.items.slice(0, 3).map((i) => bySlug.get(i.exerciseSlug)!.level);
    expect(levels.every((l) => l >= 3 && l <= 4)).toBe(true);

    const beginner = generateWeek(input({ levels: { pull: 1, push: 1 } }));
    const c2 = beginner.sessions[0].blocks.find((b) => b.kind === "circuit")!;
    expect(c2.items.slice(0, 3).every((i) => bySlug.get(i.exerciseSlug)!.level <= 1)).toBe(true);
  });

  it("marks unilateral exercises as alternate", () => {
    const w = generateWeek(input());
    for (const s of w.sessions)
      for (const b of s.blocks)
        for (const it of b.items) expect(it.side).toBe(bySlug.get(it.exerciseSlug)!.unilateral ? "alternate" : null);
  });

  it("drops a slot rather than duplicating when candidates run out", () => {
    const tiny: ExerciseDef[] = EXERCISES.filter((e) => e.category !== "pull" || e.slug === "rowing-anneaux");
    const w = generateWeek(input({ exercises: tiny }));
    const circuit = w.sessions[0].blocks.find((b) => b.kind === "circuit")!;
    expect(circuit.items).toHaveLength(4);
  });

  it("keeps slot keys stable", () => {
    expect(slotKey("STRENGTH_UPPER_A", 2, 0)).toBe("STRENGTH_UPPER_A:2:0");
    const w = generateWeek(input());
    expect(w.sessions[0].blocks[2].items[0].slotKey).toBe("STRENGTH_UPPER_A:2:0");
  });
});

describe("helpers", () => {
  it("checks equipment, treating 'none' as always available", () => {
    expect(hasEquipment({ equipment: ["none"] }, [])).toBe(true);
    expect(hasEquipment({ equipment: ["rings"] }, ["bar"])).toBe(false);
    expect(hasEquipment({ equipment: ["wall", "mat"] }, ["wall", "mat"])).toBe(true);
  });

  it("filters slot candidates by category, goal and slugs", () => {
    const c = slotCandidates({ categories: ["breathing"], slugs: ["respiration-90-90"] }, EXERCISES, DEFAULT_EQUIPMENT);
    expect(c.map((e) => e.slug)).toEqual(["respiration-90-90"]);
    const core = slotCandidates({ categories: ["core"], goal: "MUSCLE_UP" }, EXERCISES, DEFAULT_EQUIPMENT);
    expect(core.every((e) => e.goals.includes("MUSCLE_UP"))).toBe(true);
  });

  it("suggests 3 compatible alternatives, closest level first", () => {
    const current = bySlug.get("tractions-strictes")!;
    const alts = suggestAlternatives(current, EXERCISES, {
      equipment: DEFAULT_EQUIPMENT,
      excludeSlugs: ["rowing-false-grip"],
      levels: { pull: 3 },
    });
    expect(alts).toHaveLength(3);
    expect(alts.every((a) => a.category === "pull" && a.slug !== current.slug)).toBe(true);
    expect(alts.map((a) => a.slug)).not.toContain("rowing-false-grip");
    expect(alts[0].level).toBe(3);

    const noRings = suggestAlternatives(current, EXERCISES, { equipment: ["bar"], excludeSlugs: [], levels: {} });
    expect(noRings.every((a) => !a.equipment.includes("rings"))).toBe(true);
  });
});
