import { describe, expect, it } from "vitest";
import {
  actualPaceSecPerKm,
  distanceM,
  formatDistance,
  formatPace,
  formatPct,
  formatSpeed,
  paceSecPerKm,
  paceTarget,
  roundDistance,
  speedKmh,
} from "./pace";

describe("pace", () => {
  it("computes speed from VMA and percentage", () => {
    expect(speedKmh(16, 1)).toBe(16);
    expect(speedKmh(16, 0.5)).toBe(8);
  });

  it("computes pace = 60 / (VMA × %) minutes per km", () => {
    expect(paceSecPerKm(16, 1)).toBeCloseTo(225); // 3:45/km
    expect(paceSecPerKm(12, 1)).toBeCloseTo(300); // 5:00/km
    expect(() => paceSecPerKm(0, 1)).toThrow();
  });

  it("matches the SPEC example: VMA 16, 30 s at 100 % → 133 m", () => {
    expect(Math.round(distanceM(16, 1, 30))).toBe(133);
    expect(roundDistance(distanceM(16, 1.05, 15))).toBe(70);
  });

  it("formats pace, speed and distance", () => {
    expect(formatPace(225)).toBe("3:45");
    expect(formatPace(299.6)).toBe("5:00");
    expect(formatPace(359.7)).toBe("6:00");
    expect(formatSpeed(14.4)).toBe("14,4");
    expect(formatDistance(133.3)).toBe("133 m");
    expect(formatDistance(12345)).toBe("12,35 km");
    expect(roundDistance(1234)).toBe(1230);
  });

  it("builds a pace target with slow → fast range", () => {
    const t = paceTarget(16, { pctMin: 1, pctMax: 1.05 });
    expect(t.paceLabel).toBe("3:45 – 3:34/km");
    expect(t.speedLabel).toBe("16,0 – 16,8 km/h");
    const single = paceTarget(16, { pctMin: 0.95, pctMax: 0.95 });
    expect(single.paceLabel).toBe("3:57/km");
    expect(single.speedLabel).toBe("15,2 km/h");
  });

  it("formats percentages", () => {
    expect(formatPct({ pctMin: 1.05, pctMax: 1.1 })).toBe("105–110 %");
    expect(formatPct({ pctMin: 0.95, pctMax: 0.95 })).toBe("95 %");
  });

  it("computes actual pace from a recorded run", () => {
    expect(actualPaceSecPerKm(10000, 3000)).toBe(300);
    expect(actualPaceSecPerKm(0, 3000)).toBeNull();
  });
});
