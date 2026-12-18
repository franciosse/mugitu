// Test helper: builds real .FIT activity files with Garmin's encoder.
import { Encoder, Profile, type ActivityMesg, type FileIdMesg, type LapMesg, type SessionMesg } from "@garmin/fitsdk";

type Sport = NonNullable<SessionMesg["sport"]>;

export interface FixtureLap {
  durationSec: number;
  distanceM: number;
  avgHr?: number;
  intensity?: "active" | "rest" | "warmup" | "cooldown";
}

export function buildFit(opts: { start: Date; laps: FixtureLap[]; sport?: Sport; avgHr?: number }): Uint8Array {
  const encoder = new Encoder();
  const fileId: FileIdMesg = { manufacturer: "development", product: 1, timeCreated: opts.start, type: "activity" };
  encoder.onMesg(Profile.MesgNum.FILE_ID, fileId);
  let t = opts.start.getTime();
  opts.laps.forEach((l, i) => {
    const startTime = new Date(t);
    t += l.durationSec * 1000;
    const lapMesg: LapMesg = {
      messageIndex: i,
      startTime,
      timestamp: new Date(t),
      totalElapsedTime: l.durationSec,
      totalTimerTime: l.durationSec,
      totalDistance: l.distanceM,
      avgHeartRate: l.avgHr,
      intensity: l.intensity ?? "active",
    };
    encoder.onMesg(Profile.MesgNum.LAP, lapMesg);
  });
  const total = opts.laps.reduce((s, l) => s + l.durationSec, 0);
  const session: SessionMesg = {
    messageIndex: 0,
    startTime: opts.start,
    timestamp: new Date(t),
    sport: opts.sport ?? "running",
    subSport: "generic",
    totalElapsedTime: total,
    totalTimerTime: total,
    totalDistance: opts.laps.reduce((s, l) => s + l.distanceM, 0),
    avgHeartRate: opts.avgHr,
    maxHeartRate: opts.avgHr ? opts.avgHr + 15 : undefined,
    firstLapIndex: 0,
    numLaps: opts.laps.length,
  };
  encoder.onMesg(Profile.MesgNum.SESSION, session);
  const activity: ActivityMesg = {
    timestamp: new Date(t),
    totalTimerTime: total,
    numSessions: 1,
    type: "manual",
    event: "activity",
    eventType: "stop",
  };
  encoder.onMesg(Profile.MesgNum.ACTIVITY, activity);
  return encoder.close();
}
