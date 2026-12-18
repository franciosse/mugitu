// Running session plans. Plans are stored VMA-independent (percentages only),
// paces and distances are computed at display time from the current VMA.
import type { PaceRange } from "./pace";

export type CycleWeek = 1 | 2 | 3 | 4;

export type RunStepKind = "easy" | "strides" | "intervals" | "hills" | "steady" | "cooldown" | "threshold" | "race";

export interface RunStep {
  kind: RunStepKind;
  label: string;
  /** Total duration of the step in seconds (all reps included). */
  durationSec: number;
  /** Target intensity (for intervals: the effort part). */
  pct: PaceRange;
  reps?: number;
  workSec?: number;
  recoverSec?: number;
  /** Recovery intensity; null = walk or free jog. */
  recoverPct?: PaceRange | null;
  recoverLabel?: string;
  /** Fixed pace (s/km) overriding `pct`, e.g. race pace from a target time. */
  fixedPaceSecPerKm?: number;
  note?: string;
}

export interface RunPlan {
  kind: "vma" | "recovery" | "hills" | "long" | "threshold" | "activation" | "race";
  title: string;
  cycleWeek: CycleWeek;
  steps: RunStep[];
  notes: string[];
}

export interface IntervalFormat {
  workSec: number;
  restSec: number;
  pct: PaceRange;
  recoverPct: PaceRange | null;
  recoverLabel: string;
  label: string;
}

const EASY: PaceRange = { pctMin: 0.6, pctMax: 0.7 };
const TROT: PaceRange = { pctMin: 0.5, pctMax: 0.5 };

/** Rotation 15/15 → 30/30 → 45/45 → 1/1 over the 4-week cycle (SPEC §3.2). */
export const INTERVAL_FORMATS: Record<CycleWeek, IntervalFormat> = {
  1: {
    workSec: 15,
    restSec: 15,
    pct: { pctMin: 1.05, pctMax: 1.1 },
    recoverPct: null,
    recoverLabel: "Trot ou marche",
    label: "15 s / 15 s",
  },
  2: {
    workSec: 30,
    restSec: 30,
    pct: { pctMin: 1.0, pctMax: 1.05 },
    recoverPct: TROT,
    recoverLabel: "Trot ~50 % VMA",
    label: "30 s / 30 s",
  },
  3: {
    workSec: 45,
    restSec: 45,
    pct: { pctMin: 0.95, pctMax: 1.0 },
    recoverPct: TROT,
    recoverLabel: "Trot ~50 % VMA",
    label: "45 s / 45 s",
  },
  4: {
    workSec: 60,
    restSec: 60,
    pct: { pctMin: 0.95, pctMax: 0.95 },
    recoverPct: TROT,
    recoverLabel: "Trot ~50 % VMA",
    label: "1 min / 1 min",
  },
};

export interface VmaOptions {
  /** Total interval time in minutes (default 20). */
  totalMin?: number;
  /** Split into 2 sets with a recovery between them. */
  split?: boolean;
  setRestSec?: number;
  /** Pyramid: 5 min of each format in the same session instead of the weekly rotation. */
  pyramid?: boolean;
  warmupMin?: number;
  cooldownMin?: number;
}

function warmupSteps(warmupMin: number): RunStep[] {
  return [
    {
      kind: "easy",
      label: "Échauffement — footing lent",
      durationSec: warmupMin * 60,
      pct: EASY,
    },
    {
      kind: "strides",
      label: "3 lignes droites progressives",
      durationSec: 180,
      pct: { pctMin: 0.85, pctMax: 0.95 },
      reps: 3,
      workSec: 20,
      recoverSec: 40,
      recoverPct: null,
      recoverLabel: "Retour en marchant",
      note: "Accélère progressivement sur ~80 m",
    },
  ];
}

function cooldownStep(min: number): RunStep {
  return { kind: "cooldown", label: "Retour au calme — footing lent", durationSec: min * 60, pct: EASY };
}

function intervalStep(format: IntervalFormat, reps: number, label: string): RunStep {
  return {
    kind: "intervals",
    label,
    durationSec: reps * (format.workSec + format.restSec),
    pct: format.pct,
    reps,
    workSec: format.workSec,
    recoverSec: format.restSec,
    recoverPct: format.recoverPct,
    recoverLabel: format.recoverLabel,
  };
}

export function buildVmaPlan(cycleWeek: CycleWeek, opts: VmaOptions = {}): RunPlan {
  const { totalMin = 20, split = true, setRestSec = 150, pyramid = false, warmupMin = 15, cooldownMin = 8 } = opts;
  const steps: RunStep[] = [...warmupSteps(warmupMin)];
  const notes: string[] = [];

  if (pyramid) {
    const perFormatSec = (totalMin * 60) / 4;
    ([1, 2, 3, 4] as CycleWeek[]).forEach((w) => {
      const f = INTERVAL_FORMATS[w];
      const reps = Math.max(1, Math.round(perFormatSec / (f.workSec + f.restSec)));
      steps.push(intervalStep(f, reps, `${reps} × ${f.label}`));
    });
    notes.push("Format pyramide : 5 min de chaque format.");
  } else {
    const f = INTERVAL_FORMATS[cycleWeek];
    const sets = split ? 2 : 1;
    const perSetSec = (totalMin * 60) / sets;
    const reps = Math.max(1, Math.round(perSetSec / (f.workSec + f.restSec)));
    for (let s = 0; s < sets; s++) {
      steps.push(intervalStep(f, reps, sets > 1 ? `Série ${s + 1} — ${reps} × ${f.label}` : `${reps} × ${f.label}`));
      if (s < sets - 1) {
        steps.push({
          kind: "easy",
          label: "Récupération entre séries",
          durationSec: setRestSec,
          pct: TROT,
        });
      }
    }
    notes.push(`Semaine ${cycleWeek}/4 du cycle : ${f.label}.`);
  }
  steps.push(cooldownStep(cooldownMin));
  return { kind: "vma", title: "VMA fractionnée", cycleWeek, steps, notes };
}

/** Recovery jog duration: 30 → 35 → 40 min, week 4 back to 30 min. */
export function recoveryRunMin(cycleWeek: CycleWeek, baseMin = 30): number {
  return cycleWeek === 4 ? baseMin : baseMin + 5 * (cycleWeek - 1);
}

export function buildRecoveryPlan(cycleWeek: CycleWeek, baseMin = 30, minutes?: number): RunPlan {
  const min = minutes ?? recoveryRunMin(cycleWeek, baseMin);
  return {
    kind: "recovery",
    title: "Footing de récupération",
    cycleWeek,
    steps: [{ kind: "steady", label: `Footing ${min} min`, durationSec: min * 60, pct: EASY }],
    notes: ["Aisance respiratoire : tu dois pouvoir parler."],
  };
}

/** Hill reps: +1 per week over the 4-week cycle, then back to the start. */
export function hillReps(cycleWeek: CycleWeek, baseReps = 8): number {
  return baseReps + (cycleWeek - 1);
}

export function buildHillsPlan(cycleWeek: CycleWeek, opts: { baseReps?: number; workSec?: number } = {}): RunPlan {
  const { baseReps = 8, workSec = 30 } = opts;
  const reps = hillReps(cycleWeek, baseReps);
  const recoverSec = workSec * 2;
  return {
    kind: "hills",
    title: "Côtes",
    cycleWeek,
    steps: [
      { kind: "easy", label: "Échauffement — footing lent", durationSec: 15 * 60, pct: EASY },
      {
        kind: "hills",
        label: `${reps} × ${workSec} s en côte`,
        durationSec: reps * (workSec + recoverSec),
        pct: { pctMin: 0.95, pctMax: 1.0 },
        reps,
        workSec,
        recoverSec,
        recoverPct: null,
        recoverLabel: "Descente au trot",
        note: "Pente 5–8 %. Allure à la sensation : fort mais régulier.",
      },
      cooldownStep(5),
    ],
    notes: ["Buste droit, pousse dans le sol, bras dynamiques."],
  };
}

/** Long run: +5 min per week over 3 weeks, week 4 = −20 % (rounded to 5 min). */
export function longRunMin(cycleWeek: CycleWeek, baseMin = 60): number {
  if (cycleWeek === 4) return Math.round(((baseMin + 10) * 0.8) / 5) * 5;
  return baseMin + 5 * (cycleWeek - 1);
}

export interface LongRunOptions {
  /** Explicit duration (race preparation), overrides the base cycle progression. */
  minutes?: number;
  /** Final block at race pace, in minutes. */
  racePaceMin?: number;
  racePct?: number;
  racePaceSecPerKm?: number | null;
}

const LONG: PaceRange = { pctMin: 0.65, pctMax: 0.75 };

export function buildLongRunPlan(cycleWeek: CycleWeek, baseMin = 60, opts: LongRunOptions = {}): RunPlan {
  const min = opts.minutes ?? longRunMin(cycleWeek, baseMin);
  const rp = Math.min(opts.racePaceMin ?? 0, Math.max(0, min - 15));
  const steps: RunStep[] =
    rp > 0 && opts.racePct
      ? [
          { kind: "steady", label: `Endurance ${min - rp} min`, durationSec: (min - rp) * 60, pct: LONG },
          {
            kind: "steady",
            label: `${rp} min à allure course`,
            durationSec: rp * 60,
            pct: { pctMin: opts.racePct, pctMax: opts.racePct },
            fixedPaceSecPerKm: opts.racePaceSecPerKm ?? undefined,
            note: "Régulier, sans forcer : c'est ton allure objectif.",
          },
        ]
      : [{ kind: "steady", label: `Sortie longue ${min} min`, durationSec: min * 60, pct: LONG }];
  const notes =
    opts.minutes !== undefined
      ? [rp > 0 ? `Sortie longue ${min} min, dont ${rp} min à allure course.` : "Allure confortable, hydrate-toi."]
      : cycleWeek === 4
        ? ["Semaine d'allègement (−20 %)."]
        : ["Allure confortable, hydrate-toi."];
  return { kind: "long", title: "Sortie longue", cycleWeek, steps, notes };
}

/** Threshold progression over the specific phase: [reps, minutes]. */
export const THRESHOLD_STEPS: [number, number][] = [
  [2, 8],
  [3, 8],
  [2, 12],
  [3, 10],
];
const THRESHOLD: PaceRange = { pctMin: 0.85, pctMax: 0.88 };

export function buildThresholdPlan(cycleWeek: CycleWeek, step: number): RunPlan {
  const [reps, min] = THRESHOLD_STEPS[Math.max(0, Math.min(THRESHOLD_STEPS.length - 1, step))];
  return {
    kind: "threshold",
    title: "Seuil",
    cycleWeek,
    steps: [
      ...warmupSteps(15),
      {
        kind: "threshold",
        label: `${reps} × ${min} min au seuil`,
        durationSec: reps * min * 60 + (reps - 1) * 120,
        pct: THRESHOLD,
        reps,
        workSec: min * 60,
        recoverSec: 120,
        recoverPct: TROT,
        recoverLabel: "Trot 2 min",
        note: "Soutenu mais contrôlé : tu pourrais dire quelques mots.",
      },
      cooldownStep(8),
    ],
    notes: ["Préparation spécifique : travail au seuil."],
  };
}

/** Race week: short session to keep the legs sharp. */
export function buildActivationPlan(cycleWeek: CycleWeek, racePct: number, racePaceSecPerKm?: number | null): RunPlan {
  return {
    kind: "activation",
    title: "Activation",
    cycleWeek,
    steps: [
      { kind: "easy", label: "Footing lent", durationSec: 20 * 60, pct: EASY },
      {
        kind: "intervals",
        label: "4 × 1 min à allure course",
        durationSec: 4 * 60 + 3 * 60,
        pct: { pctMin: racePct, pctMax: racePct },
        fixedPaceSecPerKm: racePaceSecPerKm ?? undefined,
        reps: 4,
        workSec: 60,
        recoverSec: 60,
        recoverPct: TROT,
        recoverLabel: "Trot 1 min",
      },
      cooldownStep(5),
    ],
    notes: ["Semaine de course : on garde du rythme, sans se fatiguer."],
  };
}

export interface RaceSpec {
  name: string;
  distanceKm: number;
  racePct: number;
  racePaceSecPerKm?: number | null;
  /** Estimated race duration (seconds). */
  estimatedSec: number;
}

export function buildRacePlan(cycleWeek: CycleWeek, race: RaceSpec): RunPlan {
  const km = String(race.distanceKm).replace(".", ",");
  return {
    kind: "race",
    title: race.name,
    cycleWeek,
    steps: [
      { kind: "easy", label: "Échauffement — footing lent + 3 accélérations", durationSec: 12 * 60, pct: EASY },
      {
        kind: "race",
        label: `${race.name} — ${km} km`,
        durationSec: Math.round(race.estimatedSec),
        pct: { pctMin: race.racePct, pctMax: race.racePct },
        fixedPaceSecPerKm: race.racePaceSecPerKm ?? undefined,
        note: "Pars prudemment, accélère sur la fin si tu te sens bien.",
      },
    ],
    notes: ["Jour J ! Bonne course 🏁"],
  };
}

export function runPlanDurationSec(plan: RunPlan): number {
  return plan.steps.reduce((sum, s) => sum + s.durationSec, 0);
}
