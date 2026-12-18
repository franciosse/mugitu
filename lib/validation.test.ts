import { describe, expect, it } from "vitest";
import { raceGoalFromForm, sessionLogSchema, settingsFromForm, swapSchema } from "./validation";

const id = "3f1c2b8e-2d1a-4c5b-9e8f-1a2b3c4d5e6f";

describe("validation", () => {
  it("validates a session log", () => {
    const ok = sessionLogSchema.safeParse({ sessionId: id, rpe: 7, feedback: [{ itemId: id, rating: "easy" }] });
    expect(ok.success).toBe(true);
    expect(sessionLogSchema.safeParse({ sessionId: id, rpe: 11 }).success).toBe(false);
    expect(sessionLogSchema.safeParse({ sessionId: "nope", rpe: 5 }).success).toBe(false);
    expect(
      sessionLogSchema.safeParse({ sessionId: id, rpe: 5, feedback: [{ itemId: id, rating: "meh" }] }).success,
    ).toBe(false);
  });

  it("validates swaps", () => {
    expect(swapSchema.safeParse({ itemId: id, exerciseId: id }).success).toBe(true);
    expect(swapSchema.safeParse({ itemId: id }).success).toBe(false);
  });

  it("parses the settings form", () => {
    const f = new FormData();
    f.set("vmaKmh", "16.5");
    f.set("hiitWorkSec", "30");
    f.set("hiitRestSec", "30");
    f.set("longRunBaseMin", "60");
    f.append("equipment", "rings");
    f.append("equipment", "bar");
    f.set("soundOn", "on");
    f.set("timezone", "Europe/Paris");
    const r = settingsFromForm(f);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data).toMatchObject({ vmaKmh: 16.5, equipment: ["rings", "bar"], soundOn: true, voiceOn: false });
    }
    f.set("timezone", "Mars/Olympus");
    expect(settingsFromForm(f).success).toBe(false);
    f.set("timezone", "Europe/Paris");
    f.set("vmaKmh", "50");
    expect(settingsFromForm(f).success).toBe(false);
  });

  it("parses the race goal form", () => {
    const f = new FormData();
    f.set("name", "20 km de Paris");
    f.set("date", "2027-04-04");
    f.set("distanceKm", "20");
    f.set("targetTime", "1:45:00");
    expect(raceGoalFromForm(f)).toMatchObject({
      success: true,
      data: { name: "20 km de Paris", date: "2027-04-04", distanceKm: 20, targetTimeSec: 6300 },
    });
    f.set("distanceKm", "21,1");
    f.set("targetTime", "");
    expect(raceGoalFromForm(f)).toMatchObject({ success: true, data: { distanceKm: 21.1, targetTimeSec: null } });
    f.set("targetTime", "vite");
    expect(raceGoalFromForm(f).success).toBe(false);
    f.set("targetTime", "");
    f.set("date", "04/04/2027");
    expect(raceGoalFromForm(f).success).toBe(false);
  });
});
