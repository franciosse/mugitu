import { describe, expect, it } from "vitest";
import { formatClock, formatDuration, formatMinutes, formatRaceTime, parseDurationInput } from "./format";

describe("format", () => {
  it("formats minutes", () => {
    expect(formatMinutes(35)).toBe("35 min");
    expect(formatMinutes(60)).toBe("1 h");
    expect(formatMinutes(65)).toBe("1 h 05");
  });
  it("formats the countdown", () => {
    expect(formatClock(29.2)).toBe("30");
    expect(formatClock(0)).toBe("0");
    expect(formatClock(-1)).toBe("0");
    expect(formatClock(60)).toBe("1:00");
    expect(formatClock(125)).toBe("2:05");
  });
  it("formats durations", () => {
    expect(formatDuration(1950)).toBe("32 min 30 s");
    expect(formatDuration(1920)).toBe("32 min");
    expect(formatDuration(3720)).toBe("1 h 02");
  });
});


describe("race time input", () => {
  it("parses several formats", () => {
    expect(parseDurationInput("1:45:00")).toBe(6300);
    expect(parseDurationInput("45:30")).toBe(2730);
    expect(parseDurationInput("1h45")).toBe(6300);
    expect(parseDurationInput("2h")).toBe(7200);
    expect(parseDurationInput("  ")).toBeNull();
    expect(parseDurationInput("1:75:00")).toBeNaN();
    expect(parseDurationInput("abc")).toBeNaN();
  });
  it("formats race times", () => {
    expect(formatRaceTime(6300)).toBe("1:45:00");
    expect(formatRaceTime(2730)).toBe("45:30");
  });
});
