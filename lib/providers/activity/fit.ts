// .FIT decoding with Garmin's official SDK. Used by the manual upload and the Garmin provider.
import { Decoder, Stream } from "@garmin/fitsdk";
import { unzipSync } from "fflate";
import type { ActivityLap, ParsedActivity } from "@/lib/domain/activities";

export class FitParseError extends Error {}

type Mesg = Record<string, unknown>;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const iso = (v: unknown): string | null => (v instanceof Date && !Number.isNaN(v.getTime()) ? v.toISOString() : null);
const str = (v: unknown): string | null => (typeof v === "string" ? v : typeof v === "number" ? String(v) : null);

function isZip(bytes: Uint8Array) {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/** Accepts a raw .FIT file or a ZIP containing one (Garmin "original" download). */
export function extractFit(bytes: Uint8Array): Uint8Array {
  if (!isZip(bytes)) return bytes;
  const files = unzipSync(bytes, { filter: (f) => f.name.toLowerCase().endsWith(".fit") });
  const first = Object.values(files)[0];
  if (!first) throw new FitParseError("Archive sans fichier .FIT");
  return first;
}

export function parseFit(input: Uint8Array): ParsedActivity {
  const bytes = extractFit(input);
  const stream = Stream.fromByteArray(Array.from(bytes));
  if (!Decoder.isFIT(stream)) throw new FitParseError("Ce fichier n'est pas un fichier .FIT");
  const { messages, errors } = new Decoder(stream).read({ mergeHeartRates: false });
  const sessions = (messages.sessionMesgs ?? []) as Mesg[];
  const lapMesgs = (messages.lapMesgs ?? []) as Mesg[];
  const session = sessions[0];
  if (!session) {
    throw new FitParseError(errors.length ? `Fichier .FIT illisible (${String(errors[0])})` : "Aucune séance dans ce fichier .FIT");
  }
  const startAt = iso(session.startTime) ?? iso(lapMesgs[0]?.startTime);
  if (!startAt) throw new FitParseError("Date de l'activité introuvable");

  const laps: ActivityLap[] = lapMesgs.map((l) => ({
    startAt: iso(l.startTime) ?? startAt,
    durationSec: num(l.totalTimerTime) ?? num(l.totalElapsedTime) ?? 0,
    distanceM: num(l.totalDistance) ?? 0,
    avgHr: num(l.avgHeartRate),
    intensity: str(l.intensity),
  }));

  return {
    startAt,
    sport: str(session.sport) ?? "generic",
    subSport: str(session.subSport),
    distanceM: num(session.totalDistance) ?? laps.reduce((t, l) => t + l.distanceM, 0),
    durationSec: num(session.totalTimerTime) ?? num(session.totalElapsedTime) ?? laps.reduce((t, l) => t + l.durationSec, 0),
    avgHr: num(session.avgHeartRate),
    maxHr: num(session.maxHeartRate),
    laps,
  };
}
