// Shared domain types. Pure: no I/O, no framework imports.

export const GOALS = ["MUSCLE_UP", "HIP_ANKLE_MOBILITY", "POSTURE_BREATHING"] as const;
export type Goal = (typeof GOALS)[number];

export const CATEGORIES = [
  "pull",
  "push",
  "core",
  "mobility_hip",
  "mobility_ankle",
  "breathing",
  "legs",
  "warmup",
] as const;
export type Category = (typeof CATEGORIES)[number];

/** Categories whose level is tracked and adjusted by progression. */
export const PROGRESSION_CATEGORIES = [
  "pull",
  "push",
  "core",
  "legs",
  "mobility_hip",
  "mobility_ankle",
] as const satisfies readonly Category[];
export type ProgressionCategory = (typeof PROGRESSION_CATEGORIES)[number];

export const EQUIPMENT = ["rings", "bar", "band", "none", "mat", "wall"] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const SESSION_TYPES = [
  "STRENGTH_UPPER_A",
  "RUN_VMA",
  "RUN_RECOVERY_CORE",
  "STRENGTH_UPPER_B",
  "RUN_HILLS",
  "REST_MOBILITY",
  "RUN_LONG",
  "RACE",
] as const;
export type SessionType = (typeof SESSION_TYPES)[number];

export const BLOCK_KINDS = ["warmup", "breathing", "circuit", "mobility", "cooldown", "run"] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];

/** Stored side value. `alternate` = unilateral exercise, the timeline decides how to split it. */
export type ItemSide = "left" | "right" | "alternate" | null;

export type Level = 1 | 2 | 3 | 4 | 5;

export interface ExerciseDef {
  slug: string;
  name: string;
  goals: Goal[];
  category: Category;
  level: number;
  equipment: Equipment[];
  cues: string[];
  breathing: string;
  unilateral: boolean;
  mediaUrl?: string | null;
  contraindications?: string | null;
}

export type LevelMap = Partial<Record<Category, number>>;

export const DEFAULT_EQUIPMENT: Equipment[] = ["rings", "bar", "band", "none", "mat", "wall"];

export const SESSION_TYPE_LABELS: Record<SessionType, string> = {
  STRENGTH_UPPER_A: "Renfo haut du corps A (tirage)",
  RUN_VMA: "Course — VMA",
  RUN_RECOVERY_CORE: "Footing récup + abdos",
  STRENGTH_UPPER_B: "Renfo haut du corps B (poussée)",
  RUN_HILLS: "Course — Côtes",
  REST_MOBILITY: "Repos / mobilité",
  RUN_LONG: "Sortie longue",
  RACE: "Course objectif",
};

export const SESSION_TYPE_SHORT: Record<SessionType, string> = {
  STRENGTH_UPPER_A: "Renfo A",
  RUN_VMA: "VMA",
  RUN_RECOVERY_CORE: "Récup + abdos",
  STRENGTH_UPPER_B: "Renfo B",
  RUN_HILLS: "Côtes",
  REST_MOBILITY: "Repos",
  RUN_LONG: "Sortie longue",
  RACE: "Course objectif",
};

export const GOAL_LABELS: Record<Goal, string> = {
  MUSCLE_UP: "Muscle-up",
  HIP_ANKLE_MOBILITY: "Mobilité hanches & chevilles",
  POSTURE_BREATHING: "Posture & respiration",
};

export const CATEGORY_LABELS: Record<Category, string> = {
  pull: "Tirage",
  push: "Poussée",
  core: "Gainage",
  mobility_hip: "Mobilité hanches",
  mobility_ankle: "Mobilité chevilles",
  breathing: "Respiration",
  legs: "Jambes",
  warmup: "Échauffement",
};

export const BLOCK_LABELS: Record<BlockKind, string> = {
  warmup: "Échauffement articulaire",
  breathing: "Respiration",
  circuit: "Circuit principal",
  mobility: "Mobilité",
  cooldown: "Retour au calme",
  run: "Course",
};

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  rings: "Anneaux",
  bar: "Barre",
  band: "Élastique",
  none: "Aucun",
  mat: "Tapis",
  wall: "Mur",
};

export const RUN_SESSION_TYPES: SessionType[] = ["RUN_VMA", "RUN_RECOVERY_CORE", "RUN_HILLS", "RUN_LONG", "RACE"];

export function isRunSession(t: SessionType): boolean {
  return RUN_SESSION_TYPES.includes(t);
}
