// ISO-week helpers working on plain `YYYY-MM-DD` strings (UTC arithmetic, no timezone drift).

export interface IsoWeek {
  isoYear: number;
  isoWeek: number;
}

const DAY_MS = 86_400_000;

export function parseDate(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return formatDate(new Date(parseDate(date).getTime() + days * DAY_MS));
}

/** ISO weekday: Monday = 1 … Sunday = 7. */
export function isoWeekday(date: string): number {
  const day = parseDate(date).getUTCDay();
  return day === 0 ? 7 : day;
}

export function getIsoWeek(date: string): IsoWeek {
  const d = parseDate(date);
  const weekday = isoWeekday(date);
  // Thursday of the current week decides the ISO year.
  const thursday = new Date(d.getTime() + (4 - weekday) * DAY_MS);
  const isoYear = thursday.getUTCFullYear();
  const jan1 = Date.UTC(isoYear, 0, 1);
  const isoWeek = Math.floor((thursday.getTime() - jan1) / DAY_MS / 7) + 1;
  return { isoYear, isoWeek };
}

/** Monday (YYYY-MM-DD) of the given ISO week. */
export function mondayOfIsoWeek({ isoYear, isoWeek }: IsoWeek): string {
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4Weekday = jan4.getUTCDay() === 0 ? 7 : jan4.getUTCDay();
  const week1Monday = jan4.getTime() - (jan4Weekday - 1) * DAY_MS;
  return formatDate(new Date(week1Monday + (isoWeek - 1) * 7 * DAY_MS));
}

export function weekDates(week: IsoWeek): string[] {
  const monday = mondayOfIsoWeek(week);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function shiftWeek(week: IsoWeek, delta: number): IsoWeek {
  return getIsoWeek(addDays(mondayOfIsoWeek(week), delta * 7));
}

export function weekKey({ isoYear, isoWeek }: IsoWeek): string {
  return `${isoYear}-W${String(isoWeek).padStart(2, "0")}`;
}

export function parseWeekKey(key: string): IsoWeek | null {
  const m = /^(\d{4})-W(\d{1,2})$/.exec(key);
  if (!m) return null;
  const isoYear = Number(m[1]);
  const isoWeek = Number(m[2]);
  if (isoWeek < 1 || isoWeek > 53) return null;
  // Reject week 53 in years that only have 52 weeks.
  const normalized = getIsoWeek(mondayOfIsoWeek({ isoYear, isoWeek }));
  if (normalized.isoYear !== isoYear || normalized.isoWeek !== isoWeek) return null;
  return { isoYear, isoWeek };
}

// 1970-01-05 is a Monday: used as an absolute origin to count weeks.
const EPOCH_MONDAY = Date.UTC(1970, 0, 5);

/** Position in the 4-week training cycle (1–4), stable across years. */
export function cycleWeekOf(week: IsoWeek): 1 | 2 | 3 | 4 {
  const monday = parseDate(mondayOfIsoWeek(week)).getTime();
  const index = Math.round((monday - EPOCH_MONDAY) / (7 * DAY_MS));
  return ((((index % 4) + 4) % 4) + 1) as 1 | 2 | 3 | 4;
}

/** Today's date (YYYY-MM-DD) in the given IANA timezone. */
export function todayInTimezone(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parts;
}

const WEEKDAY_FR = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const MONTH_FR = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

export function weekdayLabel(date: string): string {
  return WEEKDAY_FR[isoWeekday(date) - 1];
}

export function shortDateLabel(date: string): string {
  const d = parseDate(date);
  return `${d.getUTCDate()} ${MONTH_FR[d.getUTCMonth()]}`;
}
