import { describe, expect, it } from "vitest";
import {
  addDays,
  cycleWeekOf,
  getIsoWeek,
  isoWeekday,
  mondayOfIsoWeek,
  parseWeekKey,
  shiftWeek,
  shortDateLabel,
  todayInTimezone,
  weekDates,
  weekdayLabel,
  weekKey,
} from "./dates";

describe("dates", () => {
  it("computes ISO weeks, including year boundaries", () => {
    expect(getIsoWeek("2026-12-18")).toEqual({ isoYear: 2026, isoWeek: 51 });
    expect(getIsoWeek("2021-01-03")).toEqual({ isoYear: 2020, isoWeek: 53 });
    expect(getIsoWeek("2024-12-30")).toEqual({ isoYear: 2025, isoWeek: 1 });
    expect(getIsoWeek("2026-01-01")).toEqual({ isoYear: 2026, isoWeek: 1 });
  });

  it("finds the Monday of an ISO week and lists its 7 days", () => {
    expect(mondayOfIsoWeek({ isoYear: 2026, isoWeek: 51 })).toBe("2026-12-14");
    expect(mondayOfIsoWeek({ isoYear: 2020, isoWeek: 53 })).toBe("2020-12-28");
    const days = weekDates({ isoYear: 2026, isoWeek: 51 });
    expect(days).toHaveLength(7);
    expect(days[0]).toBe("2026-12-14");
    expect(days[6]).toBe("2026-12-20");
  });

  it("handles weekdays and day arithmetic", () => {
    expect(isoWeekday("2026-12-14")).toBe(1);
    expect(isoWeekday("2026-12-20")).toBe(7);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(weekdayLabel("2026-12-18")).toBe("vendredi");
    expect(shortDateLabel("2026-12-18")).toBe("18 déc.");
  });

  it("shifts weeks across years", () => {
    expect(shiftWeek({ isoYear: 2026, isoWeek: 53 - 1 }, 1)).toEqual({ isoYear: 2026, isoWeek: 53 });
    expect(shiftWeek({ isoYear: 2026, isoWeek: 53 }, 1)).toEqual({ isoYear: 2027, isoWeek: 1 });
    expect(shiftWeek({ isoYear: 2027, isoWeek: 1 }, -1)).toEqual({ isoYear: 2026, isoWeek: 53 });
  });

  it("serializes and parses week keys", () => {
    expect(weekKey({ isoYear: 2026, isoWeek: 5 })).toBe("2026-W05");
    expect(parseWeekKey("2026-W05")).toEqual({ isoYear: 2026, isoWeek: 5 });
    expect(parseWeekKey("2025-W53")).toBeNull(); // 2025 has 52 ISO weeks
    expect(parseWeekKey("2026-W53")).toEqual({ isoYear: 2026, isoWeek: 53 });
    expect(parseWeekKey("nope")).toBeNull();
    expect(parseWeekKey("2026-W60")).toBeNull();
  });

  it("cycles through weeks 1–4 consecutively", () => {
    const start = { isoYear: 2026, isoWeek: 40 };
    const cycle = Array.from({ length: 8 }, (_, i) => cycleWeekOf(shiftWeek(start, i)));
    for (let i = 1; i < cycle.length; i++) expect(cycle[i]).toBe((cycle[i - 1] % 4) + 1);
    // Continuous across a year boundary.
    expect(cycleWeekOf({ isoYear: 2027, isoWeek: 1 })).toBe((cycleWeekOf({ isoYear: 2026, isoWeek: 53 }) % 4) + 1);
  });

  it("computes today in a timezone", () => {
    const now = new Date("2026-12-18T23:30:00Z");
    expect(todayInTimezone(now, "Europe/Paris")).toBe("2026-12-19");
    expect(todayInTimezone(now, "UTC")).toBe("2026-12-18");
  });
});
