// VMA-based running calculations. All percentages are fractions (1.0 = 100 % VMA).

/** Speed in km/h at a given fraction of VMA. */
export function speedKmh(vmaKmh: number, pct: number): number {
  return vmaKmh * pct;
}

/** Pace in seconds per km: allure (min/km) = 60 / (VMA × %). */
export function paceSecPerKm(vmaKmh: number, pct: number): number {
  const speed = speedKmh(vmaKmh, pct);
  if (speed <= 0) throw new Error("Speed must be positive");
  return 3600 / speed;
}

/** Distance in metres covered in `durationSec`: VMA / 3.6 × % × durée. */
export function distanceM(vmaKmh: number, pct: number, durationSec: number): number {
  return (vmaKmh / 3.6) * pct * durationSec;
}

/** Formats seconds-per-km as `m:ss`. */
export function formatPace(secPerKm: number): string {
  let minutes = Math.floor(secPerKm / 60);
  let seconds = Math.round(secPerKm - minutes * 60);
  if (seconds === 60) {
    minutes += 1;
    seconds = 0;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function formatSpeed(kmh: number): string {
  return kmh.toFixed(1).replace(".", ",");
}

/** Rounds a distance for display: nearest metre below 1 km, else nearest 10 m. */
export function roundDistance(m: number): number {
  return m < 1000 ? Math.round(m) : Math.round(m / 10) * 10;
}

export function formatDistance(m: number): string {
  const r = roundDistance(m);
  return r < 1000 ? `${r} m` : `${(r / 1000).toFixed(2).replace(".", ",")} km`;
}

export interface PaceRange {
  /** Lower bound of the % VMA range (slower pace). */
  pctMin: number;
  /** Upper bound of the % VMA range (faster pace). */
  pctMax: number;
}

export interface PaceTarget {
  pctMin: number;
  pctMax: number;
  /** Pace range as text, fastest last: e.g. "3:58 – 3:45". */
  paceLabel: string;
  speedLabel: string;
  paceSlowSecPerKm: number;
  paceFastSecPerKm: number;
  speedMinKmh: number;
  speedMaxKmh: number;
}

export function paceTarget(vmaKmh: number, { pctMin, pctMax }: PaceRange): PaceTarget {
  const slow = paceSecPerKm(vmaKmh, pctMin);
  const fast = paceSecPerKm(vmaKmh, pctMax);
  const sMin = speedKmh(vmaKmh, pctMin);
  const sMax = speedKmh(vmaKmh, pctMax);
  const same = Math.abs(pctMax - pctMin) < 1e-9;
  return {
    pctMin,
    pctMax,
    paceSlowSecPerKm: slow,
    paceFastSecPerKm: fast,
    speedMinKmh: sMin,
    speedMaxKmh: sMax,
    paceLabel: same ? `${formatPace(fast)}/km` : `${formatPace(slow)} – ${formatPace(fast)}/km`,
    speedLabel: same ? `${formatSpeed(sMax)} km/h` : `${formatSpeed(sMin)} – ${formatSpeed(sMax)} km/h`,
  };
}

export function formatPct({ pctMin, pctMax }: PaceRange): string {
  const a = Math.round(pctMin * 100);
  const b = Math.round(pctMax * 100);
  return a === b ? `${a} %` : `${a}–${b} %`;
}

/** Average pace from a recorded run (distance in metres, duration in seconds). */
export function actualPaceSecPerKm(distanceMeters: number, durationSec: number): number | null {
  if (distanceMeters <= 0 || durationSec <= 0) return null;
  return durationSec / (distanceMeters / 1000);
}

/** Target from a fixed pace (e.g. derived from a race target time) instead of a % of VMA. */
export function fixedPaceTarget(vmaKmh: number, secPerKm: number): PaceTarget {
  const speed = 3600 / secPerKm;
  const pct = speed / vmaKmh;
  return {
    pctMin: pct,
    pctMax: pct,
    paceSlowSecPerKm: secPerKm,
    paceFastSecPerKm: secPerKm,
    speedMinKmh: speed,
    speedMaxKmh: speed,
    paceLabel: `${formatPace(secPerKm)}/km`,
    speedLabel: `${formatSpeed(speed)} km/h`,
  };
}

/** Pace target of a run step: fixed pace when given, else the % VMA range. */
export function resolveTarget(vmaKmh: number, pct: PaceRange, fixedSecPerKm?: number | null): PaceTarget {
  return fixedSecPerKm ? fixedPaceTarget(vmaKmh, fixedSecPerKm) : paceTarget(vmaKmh, pct);
}
