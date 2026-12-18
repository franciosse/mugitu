// Level progression (SPEC §4.3): two consecutive "too easy" sessions on a category → +1,
// two consecutive "too hard" → −1. Levels are bounded to 1–5.
import { PROGRESSION_CATEGORIES, type Category, type LevelMap, type ProgressionCategory } from "./types";
import { DEFAULT_LEVEL } from "./generator";

export type Rating = "easy" | "ok" | "hard";

export const RATING_LABELS: Record<Rating, string> = {
  easy: "Trop facile",
  ok: "OK",
  hard: "Trop dur",
};

export interface SessionFeedback {
  completedAt: Date;
  ratings: { category: Category; rating: Rating }[];
}

export interface LevelChange {
  category: ProgressionCategory;
  from: number;
  to: number;
  reason: string;
}

export const MIN_LEVEL = 1;
export const MAX_LEVEL = 5;

/** Verdict of one session for one category: any "hard" wins, then "easy" only if all easy. */
export function sessionVerdict(ratings: readonly Rating[]): Rating | null {
  if (ratings.length === 0) return null;
  if (ratings.includes("hard")) return "hard";
  if (ratings.every((r) => r === "easy")) return "easy";
  return "ok";
}

/**
 * Computes level changes from the feedback history.
 * @param since per-category date of the last level change: older sessions are ignored,
 *              so one change needs two new consecutive sessions.
 */
export function computeLevelChanges(
  levels: LevelMap,
  history: readonly SessionFeedback[],
  since: Partial<Record<Category, Date>> = {},
): LevelChange[] {
  const sorted = [...history].sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime());
  const changes: LevelChange[] = [];

  for (const category of PROGRESSION_CATEGORIES) {
    const after = since[category]?.getTime() ?? -Infinity;
    const verdicts = sorted
      .filter((s) => s.completedAt.getTime() > after)
      .map((s) => sessionVerdict(s.ratings.filter((r) => r.category === category).map((r) => r.rating)))
      .filter((v): v is Rating => v !== null);
    if (verdicts.length < 2) continue;
    const [prev, last] = verdicts.slice(-2);
    const from = levels[category] ?? DEFAULT_LEVEL;
    if (prev === "easy" && last === "easy" && from < MAX_LEVEL) {
      changes.push({ category, from, to: from + 1, reason: "2 séances consécutives trop faciles" });
    } else if (prev === "hard" && last === "hard" && from > MIN_LEVEL) {
      changes.push({ category, from, to: from - 1, reason: "2 séances consécutives trop dures" });
    }
  }
  return changes;
}

export interface Milestone {
  key: string;
  label: string;
  detail: string;
}

/** Muscle-up progression milestones shown on /goals. */
export const MUSCLE_UP_MILESTONES: Milestone[] = [
  { key: "dead-hang-60", label: "Suspension 60 s", detail: "Suspension active à la barre ou aux anneaux" },
  { key: "pullups-8", label: "8 tractions strictes", detail: "Menton au-dessus de la barre, bras tendus en bas" },
  { key: "ring-support-30", label: "Support anneaux 30 s", detail: "Bras tendus, anneaux tournés vers l'extérieur" },
  { key: "ring-dips-5", label: "5 dips aux anneaux", detail: "Amplitude complète, épaules sous les coudes" },
  { key: "false-grip-20", label: "False grip 20 s", detail: "Suspension en false grip aux anneaux" },
  { key: "chest-to-bar-5", label: "5 tractions poitrine à la barre", detail: "Tirage explosif jusqu'au sternum" },
  { key: "transition-floor", label: "Transition au sol", detail: "Transition muscle-up pieds en appui" },
  { key: "negative-mu-3", label: "3 muscle-up négatifs", detail: "Descente contrôlée de 5 s" },
  { key: "muscle-up", label: "Muscle-up aux anneaux", detail: "Le premier, propre !" },
];
