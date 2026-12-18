// Weekly template definitions. Stored in DB (day_templates.params) and seeded from DEFAULT_WEEK_TEMPLATE.
import type { RaceSpec } from "./run";
import type { BlockKind, Category, Goal, SessionType } from "./types";

export interface SlotSpec {
  categories: Category[];
  goal?: Goal;
  /** Restrict to these exercise slugs (in order of preference is not guaranteed). */
  slugs?: string[];
}

export type UnilateralMode = "auto" | "perSide";

export interface BlockSpec {
  kind: Exclude<BlockKind, "run">;
  rounds?: number;
  /** Fixed durations. Ignored when `useHiit` is true (user settings are used instead). */
  workSec?: number;
  restSec?: number;
  restBetweenRoundsSec?: number;
  /** Take effort / rest durations from the user's HIIT settings. */
  useHiit?: boolean;
  unilateralMode?: UnilateralMode;
  slots: SlotSpec[];
}

export type RunSpec =
  | { kind: "vma"; totalMin?: number; split?: boolean; setRestSec?: number; pyramid?: boolean }
  | { kind: "recovery"; baseMin?: number; minutes?: number }
  | { kind: "hills"; baseReps?: number; workSec?: number }
  | {
      kind: "long";
      baseMin?: number;
      minutes?: number;
      racePaceMin?: number;
      racePct?: number;
      racePaceSecPerKm?: number | null;
    }
  | { kind: "threshold"; step: number }
  | { kind: "activation"; racePct: number; racePaceSecPerKm?: number | null }
  | ({ kind: "race" } & RaceSpec);

export interface DayTemplateParams {
  /** Optional sessions (Saturday) are shown as a rest day unless the user starts them. */
  optional?: boolean;
  run?: RunSpec;
  blocks: BlockSpec[];
}

export interface DayTemplate {
  weekday: number; // 1 = Monday … 7 = Sunday
  sessionType: SessionType;
  params: DayTemplateParams;
}

const repeat = (n: number, slot: SlotSpec): SlotSpec[] => Array.from({ length: n }, () => slot);

const WARMUP: BlockSpec = {
  kind: "warmup",
  rounds: 1,
  workSec: 30,
  restSec: 0,
  slots: repeat(10, { categories: ["warmup"] }),
};

const BREATHING: BlockSpec = {
  kind: "breathing",
  rounds: 1,
  workSec: 120,
  restSec: 0,
  slots: [{ categories: ["breathing"], slugs: ["respiration-90-90"] }],
};

const COOLDOWN: BlockSpec = {
  kind: "cooldown",
  rounds: 1,
  workSec: 120,
  restSec: 0,
  slots: [{ categories: ["breathing"], slugs: ["respiration-position-enfant", "respiration-90-90"] }],
};

const HIIT_MOBILITY: BlockSpec = {
  kind: "mobility",
  rounds: 1,
  useHiit: true,
  slots: [
    { categories: ["mobility_hip"], goal: "HIP_ANKLE_MOBILITY" },
    { categories: ["mobility_ankle"], goal: "HIP_ANKLE_MOBILITY" },
    { categories: ["mobility_hip"], goal: "HIP_ANKLE_MOBILITY" },
    { categories: ["mobility_hip"], goal: "HIP_ANKLE_MOBILITY" },
    { categories: ["mobility_ankle"], goal: "HIP_ANKLE_MOBILITY" },
    { categories: ["mobility_hip"], goal: "HIP_ANKLE_MOBILITY" },
  ],
};

const PULL: SlotSpec = { categories: ["pull"], goal: "MUSCLE_UP" };
const PUSH: SlotSpec = { categories: ["push"], goal: "MUSCLE_UP" };
const CORE: SlotSpec = { categories: ["core"], goal: "POSTURE_BREATHING" };
const LEGS: SlotSpec = { categories: ["legs"] };

function strength(main: SlotSpec[]): DayTemplateParams {
  return {
    blocks: [
      WARMUP,
      BREATHING,
      { kind: "circuit", rounds: 3, useHiit: true, restBetweenRoundsSec: 60, slots: main },
      HIIT_MOBILITY,
      COOLDOWN,
    ],
  };
}

export const DEFAULT_WEEK_TEMPLATE: DayTemplate[] = [
  { weekday: 1, sessionType: "STRENGTH_UPPER_A", params: strength([PULL, PULL, PUSH, CORE, LEGS]) },
  { weekday: 2, sessionType: "RUN_VMA", params: { run: { kind: "vma", totalMin: 20, split: true, setRestSec: 150 }, blocks: [] } },
  {
    weekday: 3,
    sessionType: "RUN_RECOVERY_CORE",
    params: {
      run: { kind: "recovery", baseMin: 30 },
      blocks: [{ kind: "circuit", rounds: 2, useHiit: true, restBetweenRoundsSec: 60, slots: repeat(5, CORE) }],
    },
  },
  { weekday: 4, sessionType: "STRENGTH_UPPER_B", params: strength([PUSH, PUSH, PULL, CORE, LEGS]) },
  { weekday: 5, sessionType: "RUN_HILLS", params: { run: { kind: "hills", baseReps: 8, workSec: 30 }, blocks: [] } },
  {
    weekday: 6,
    sessionType: "REST_MOBILITY",
    params: {
      optional: true,
      blocks: [
        {
          kind: "mobility",
          rounds: 1,
          workSec: 45,
          restSec: 0,
          unilateralMode: "perSide",
          slots: [
            { categories: ["breathing"] },
            { categories: ["mobility_hip"] },
            { categories: ["mobility_ankle"] },
            { categories: ["mobility_hip"] },
            { categories: ["core"], goal: "POSTURE_BREATHING" },
            { categories: ["mobility_hip"] },
            { categories: ["mobility_ankle"] },
            { categories: ["mobility_hip"] },
            { categories: ["core"], goal: "POSTURE_BREATHING" },
            { categories: ["mobility_hip"] },
            { categories: ["mobility_ankle"] },
            { categories: ["mobility_hip"] },
            { categories: ["legs"] },
            { categories: ["mobility_hip"] },
            { categories: ["breathing"] },
          ],
        },
      ],
    },
  },
  { weekday: 7, sessionType: "RUN_LONG", params: { run: { kind: "long", baseMin: 60 }, blocks: [] } },
];
