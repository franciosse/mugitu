import { describe, expect, it } from "vitest";
import { EXERCISES } from "@/lib/db/seed/exercises";
import { getIsoWeek, shiftWeek, type IsoWeek } from "./dates";
import { generateWeek } from "./generator";
import {
  adaptTemplate,
  estimateRaceSec,
  maxRacePaceMin,
  peakLongRunMin,
  phaseForWeek,
  phaseWindows,
  preparationWeeks,
  racePaceSecPerKm,
  racePct,
  taperFactor,
  weeksUntil,
  type RaceGoal,
} from "./periodization";
import { DEFAULT_WEEK_TEMPLATE, type DayTemplate } from "./templates";
import { DEFAULT_EQUIPMENT } from "./types";

// 20 km on Sunday 4 April 2027 (ISO week 2027-W13).
const race20: RaceGoal = { id: "r1", name: "20 km", date: "2027-04-04", distanceKm: 20, targetTimeSec: 6300 };
const raceWeek = getIsoWeek(race20.date);
const weeksBefore = (n: number): IsoWeek => shiftWeek(raceWeek, -n);
const opts = { baseLongMin: 60, vmaKmh: 15 };

function day(template: DayTemplate[], weekday: number) {
  return template.find((d) => d.weekday === weekday)!;
}

describe("periodization helpers", () => {
  it("counts weeks until the race week", () => {
    expect(weeksUntil({ isoYear: 2026, isoWeek: 53 }, "2027-04-04")).toBe(13);
    expect(weeksUntil(raceWeek, "2027-03-29")).toBe(0);
    expect(weeksUntil(shiftWeek(raceWeek, 1), race20.date)).toBe(-1);
  });

  it("sizes the phases by distance", () => {
    expect(phaseWindows(10)).toEqual({ specific: 5, taper: 1 });
    expect(phaseWindows(20)).toEqual({ specific: 5, taper: 2 });
    expect(phaseWindows(42.195)).toEqual({ specific: 8, taper: 3 });
    expect(preparationWeeks(20)).toBe(8);
  });

  it("derives race intensity and pace", () => {
    expect(racePct(5)).toBe(0.95);
    expect(racePct(10)).toBe(0.9);
    expect(racePct(20)).toBe(0.85);
    expect(racePct(42.195)).toBe(0.78);
    expect(racePaceSecPerKm(race20)).toBe(315); // 1 h 45 → 5:15/km
    expect(racePaceSecPerKm({ distanceKm: 20, targetTimeSec: null })).toBeNull();
    expect(estimateRaceSec(race20, 15)).toBe(6300);
    // Without target: 20 km at 85 % of 15 km/h
    expect(Math.round(estimateRaceSec({ distanceKm: 20, targetTimeSec: null }, 15))).toBe(Math.round((20 / 12.75) * 3600));
  });

  it("has sensible peak long runs and taper factors", () => {
    expect(peakLongRunMin(20)).toBe(105);
    expect(maxRacePaceMin(20)).toBe(30);
    expect(taperFactor(20, 2)).toBe(0.7);
    expect(taperFactor(20, 1)).toBe(0.5);
    expect(taperFactor(10, 1)).toBe(0.6);
    expect(taperFactor(42.195, 3)).toBe(0.75);
  });
});

describe("phaseForWeek", () => {
  it("is foundation without any race", () => {
    expect(phaseForWeek({ isoYear: 2027, isoWeek: 5 }, [])).toMatchObject({ phase: "base", race: null });
  });

  it("walks base → specific → peak → taper → race → recovery → base", () => {
    const phases = [13, 9, 8, 4, 3, 2, 1, 0].map((n) => phaseForWeek(weeksBefore(n), [race20]).phase);
    expect(phases).toEqual(["base", "base", "specific", "specific", "peak", "taper", "taper", "race"]);
    expect(phaseForWeek(shiftWeek(raceWeek, 1), [race20])).toMatchObject({ phase: "recovery", race: race20 });
    expect(phaseForWeek(shiftWeek(raceWeek, 2), [race20]).phase).toBe("base");
  });

  it("indexes the specific weeks", () => {
    expect(phaseForWeek(weeksBefore(8), [race20])).toMatchObject({ specificIndex: 0, specificLength: 5 });
    expect(phaseForWeek(weeksBefore(4), [race20])).toMatchObject({ specificIndex: 4 });
  });

  it("keeps the race in sight during foundation weeks", () => {
    expect(phaseForWeek(weeksBefore(13), [race20])).toMatchObject({ phase: "base", race: race20, weeksBefore: 13 });
  });

  it("follows the nearest upcoming race", () => {
    const tenK: RaceGoal = { id: "r2", name: "10 km", date: "2027-03-07", distanceKm: 10, targetTimeSec: null };
    expect(phaseForWeek(getIsoWeek("2027-03-01"), [race20, tenK])).toMatchObject({ phase: "race", race: tenK });
    // The week after the 10 km: the 20 km is 3 weeks away (peak) and wins over recovery.
    expect(phaseForWeek(getIsoWeek("2027-03-08"), [race20, tenK])).toMatchObject({ phase: "peak", race: race20 });
  });
});

describe("adaptTemplate", () => {
  const T = DEFAULT_WEEK_TEMPLATE;

  it("leaves foundation weeks untouched", () => {
    expect(adaptTemplate(T, phaseForWeek(weeksBefore(12), [race20]), opts)).toEqual(T);
  });

  it("alternates threshold and VMA and grows the long run in the specific phase", () => {
    const longs: number[] = [];
    const tuesdays: string[] = [];
    for (let n = 8; n >= 4; n--) {
      const t = adaptTemplate(T, phaseForWeek(weeksBefore(n), [race20]), opts);
      tuesdays.push(day(t, 2).params.run!.kind);
      const long = day(t, 7).params.run!;
      expect(long.kind).toBe("long");
      if (long.kind === "long") {
        longs.push(long.minutes!);
        expect(long.racePaceMin).toBeGreaterThanOrEqual(10);
        expect(long.racePaceSecPerKm).toBe(315);
      }
    }
    expect(tuesdays).toEqual(["threshold", "vma", "threshold", "vma", "threshold"]);
    for (let i = 1; i < longs.length; i++) expect(longs[i]).toBeGreaterThanOrEqual(longs[i - 1]);
    expect(longs[0]).toBeGreaterThanOrEqual(60);
    expect(longs.at(-1)).toBeLessThan(105);
  });

  it("peaks with the longest long run and a threshold session", () => {
    const t = adaptTemplate(T, phaseForWeek(weeksBefore(3), [race20]), opts);
    expect(day(t, 2).params.run).toEqual({ kind: "threshold", step: 3 });
    expect(day(t, 7).params.run).toMatchObject({ kind: "long", minutes: 105, racePaceMin: 30 });
  });

  it("reduces volume during the taper", () => {
    const t = adaptTemplate(T, phaseForWeek(weeksBefore(1), [race20]), opts);
    expect(day(t, 2).params.run).toMatchObject({ kind: "vma", totalMin: 10, split: false });
    expect(day(t, 5).params.run).toMatchObject({ kind: "hills", baseReps: 4 });
    expect(day(t, 7).params.run).toMatchObject({ kind: "long", minutes: 55 });
    const circuit = day(t, 1).params.blocks.find((b) => b.kind === "circuit")!;
    expect(circuit.rounds).toBe(2);
    const core = day(t, 3).params.blocks.find((b) => b.kind === "circuit")!;
    expect(core.rounds).toBe(1);
  });

  it("puts the race on its day, rests the day before and after", () => {
    const t = adaptTemplate(T, phaseForWeek(raceWeek, [race20]), opts);
    expect(day(t, 7).sessionType).toBe("RACE");
    expect(day(t, 7).params.run).toMatchObject({ kind: "race", distanceKm: 20, racePaceSecPerKm: 315, estimatedSec: 6300 });
    expect(day(t, 6).sessionType).toBe("REST_MOBILITY");
    expect(day(t, 2).params.run).toMatchObject({ kind: "activation" });
    expect(day(t, 5).sessionType).toBe("RUN_RECOVERY_CORE");

    const saturdayRace = { ...race20, date: "2027-04-03" };
    const t2 = adaptTemplate(T, phaseForWeek(raceWeek, [saturdayRace]), opts);
    expect(day(t2, 6).sessionType).toBe("RACE");
    expect(day(t2, 5).sessionType).toBe("REST_MOBILITY");
    expect(day(t2, 7).sessionType).toBe("REST_MOBILITY");
  });

  it("eases the week after the race", () => {
    const t = adaptTemplate(T, phaseForWeek(shiftWeek(raceWeek, 1), [race20]), opts);
    expect(day(t, 2).sessionType).toBe("RUN_RECOVERY_CORE");
    expect(day(t, 7).params.run).toMatchObject({ kind: "long", minutes: 35 });
    expect(day(t, 1)).toEqual(day(T, 1));
  });

  it("generates a full race week with the generator", () => {
    const info = phaseForWeek(raceWeek, [race20]);
    const w = generateWeek({
      userId: "u",
      week: raceWeek,
      template: adaptTemplate(T, info, opts),
      exercises: EXERCISES,
      levels: {},
      equipment: DEFAULT_EQUIPMENT,
      hiit: { workSec: 30, restSec: 30 },
    });
    const sunday = w.sessions.find((s) => s.date === "2027-04-04")!;
    expect(sunday.sessionType).toBe("RACE");
    expect(sunday.runPlan?.kind).toBe("race");
    expect(sunday.estimatedMin).toBe(Math.round((12 * 60 + 6300) / 60));
    const tuesday = w.sessions.find((s) => s.weekday === 2)!;
    expect(tuesday.runPlan?.steps.find((s) => s.reps)?.fixedPaceSecPerKm).toBe(315);
  });
});
