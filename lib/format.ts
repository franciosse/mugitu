export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

/** Countdown display: m:ss above one minute, plain seconds below. */
export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.ceil(totalSec));
  if (s < 60) return String(s);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h} h ${String(m).padStart(2, "0")}`;
  return r === 0 ? `${m} min` : `${m} min ${String(r).padStart(2, "0")} s`;
}

/** Parses "h:mm:ss", "mm:ss" or "1h45" into seconds. Empty → null, invalid → NaN. */
export function parseDurationInput(raw: string): number | null {
  const v = raw.trim().toLowerCase().replace(/\s+/g, "");
  if (v === "") return null;
  const hm = /^(\d+)h(\d{1,2})?$/.exec(v);
  if (hm) return Number(hm[1]) * 3600 + Number(hm[2] ?? 0) * 60;
  const parts = v.split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return Number.NaN;
  const nums = parts.map(Number);
  if (nums.slice(1).some((n) => n >= 60)) return Number.NaN;
  return nums.length === 3 ? nums[0] * 3600 + nums[1] * 60 + nums[2] : nums[0] * 60 + nums[1];
}

/** Formats seconds as "h:mm:ss" (or "mm:ss" under one hour). */
export function formatRaceTime(sec: number): string {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mmss = `${String(m).padStart(h ? 2 : 1, "0")}:${String(r).padStart(2, "0")}`;
  return h ? `${h}:${mmss}` : mmss;
}
