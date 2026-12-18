import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { extractFit, FitParseError, parseFit } from "./fit";
import { buildFit } from "./fit-fixture";

const start = new Date("2026-12-15T07:30:00Z");

describe("parseFit", () => {
  const fit = buildFit({
    start,
    avgHr: 150,
    laps: [
      { durationSec: 900, distanceM: 2700, avgHr: 130, intensity: "warmup" },
      { durationSec: 30, distanceM: 140, avgHr: 165 },
      { durationSec: 30, distanceM: 70, avgHr: 150, intensity: "rest" },
    ],
  });

  it("decodes the session and its laps", () => {
    const a = parseFit(fit);
    expect(a).toMatchObject({ startAt: start.toISOString(), sport: "running", distanceM: 2910, durationSec: 960, avgHr: 150, maxHr: 165 });
    expect(a.laps).toHaveLength(3);
    expect(a.laps[1]).toMatchObject({ durationSec: 30, distanceM: 140, avgHr: 165, intensity: "active" });
    expect(a.laps[2].intensity).toBe("rest");
  });

  it("reads the FIT file inside a Garmin ZIP download", () => {
    const zip = zipSync({ "123456_ACTIVITY.fit": fit });
    expect(extractFit(zip)).toEqual(fit);
    expect(parseFit(zip).distanceM).toBe(2910);
    expect(() => extractFit(zipSync({ "readme.txt": new Uint8Array([1, 2]) }))).toThrow(FitParseError);
  });

  it("rejects non-FIT files", () => {
    expect(() => parseFit(new TextEncoder().encode("hello, this is not a fit file"))).toThrow(FitParseError);
  });

  it("keeps the sport of non-running activities", () => {
    expect(parseFit(buildFit({ start, sport: "cycling", laps: [{ durationSec: 600, distanceM: 5000 }] })).sport).toBe("cycling");
  });
});
