import { describe, expect, it } from "vitest";
import { formatClock, formatDuration, formatMinutes } from "./format";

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
