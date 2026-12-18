// Converts a session plan into a flat list of timed steps. The Player only reads this list.
import type { PaceRange } from "./pace";
import type { RunPlan } from "./run";
import type { UnilateralMode } from "./templates";
import { BLOCK_LABELS, type BlockKind, type ItemSide } from "./types";

export interface PlanItem {
  /** Opaque key of the session item (DB id), used for swaps. */
  key?: string;
  exerciseId: string;
  side: ItemSide;
}

export interface PlanBlock {
  kind: BlockKind;
  rounds: number;
  workSec: number;
  restSec: number;
  restBetweenRoundsSec: number;
  unilateralMode?: UnilateralMode;
  items: PlanItem[];
}

export interface SessionPlan {
  blocks: PlanBlock[];
  runPlan?: RunPlan | null;
}

export interface ExerciseLookup {
  [exerciseId: string]: { name: string; unilateral: boolean } | undefined;
}

export type StepKind = "work" | "rest" | "transition";

export interface RunTarget {
  pct: PaceRange;
  /** Fixed pace (s/km) overriding `pct` (race pace from a target time). */
  fixedPaceSecPerKm?: number;
  /** Present when the step is a short repetition (distance makes sense). */
  showDistance: boolean;
}

export interface TimelineStep {
  kind: StepKind;
  durationSec: number;
  label: string;
  exerciseId?: string;
  itemKey?: string;
  side?: "left" | "right";
  blockKind: BlockKind;
  blockIndex: number;
  round: number;
  totalRounds: number;
  /** 1-based position of the exercise in the round. */
  position: number;
  totalPositions: number;
  /** Exercise coming next (shown during rest / transition). */
  nextExerciseId?: string;
  nextLabel?: string;
  run?: RunTarget;
  note?: string;
}

export interface TimelineOptions {
  /** "Get ready" step before each block (0 to disable). */
  transitionSec?: number;
}

function exerciseName(lookup: ExerciseLookup, id: string): string {
  return lookup[id]?.name ?? "Exercice";
}

function sideLabel(side: "left" | "right"): string {
  return side === "left" ? "côté gauche" : "côté droit";
}

interface WorkPart {
  durationSec: number;
  side?: "left" | "right";
}

/** How a single exercise occurrence is split into work parts. */
export function workParts(
  item: PlanItem,
  isUnilateral: boolean,
  workSec: number,
  round: number,
  rounds: number,
  mode: UnilateralMode = "auto",
): WorkPart[] {
  const unilateral = item.side === "alternate" || (item.side === null && isUnilateral);
  if (item.side === "left" || item.side === "right") return [{ durationSec: workSec, side: item.side }];
  if (!unilateral) return [{ durationSec: workSec }];
  if (mode === "perSide") {
    return [
      { durationSec: workSec, side: "left" },
      { durationSec: workSec, side: "right" },
    ];
  }
  // auto: alternate sides across rounds when the round count is even, else split the effort in two.
  if (rounds % 2 === 0) return [{ durationSec: workSec, side: round % 2 === 1 ? "left" : "right" }];
  const first = Math.ceil(workSec / 2);
  return [
    { durationSec: first, side: "left" },
    { durationSec: workSec - first, side: "right" },
  ];
}

function runSteps(plan: RunPlan, blockIndex: number): TimelineStep[] {
  const steps: TimelineStep[] = [];
  const total = plan.steps.length;
  plan.steps.forEach((s, i) => {
    const base = {
      blockKind: "run" as const,
      blockIndex,
      round: 1,
      totalRounds: 1,
      position: i + 1,
      totalPositions: total,
      note: s.note,
    };
    if (s.reps && s.workSec) {
      const repLabel =
        s.kind === "hills" ? "Côte" : s.kind === "strides" ? "Ligne droite" : s.kind === "threshold" ? "Seuil" : "Effort";
      for (let r = 1; r <= s.reps; r++) {
        steps.push({
          ...base,
          kind: "work",
          durationSec: s.workSec,
          label: `${repLabel} ${r}/${s.reps}`,
          round: r,
          totalRounds: s.reps,
          run: { pct: s.pct, fixedPaceSecPerKm: s.fixedPaceSecPerKm, showDistance: s.kind === "intervals" },
        });
        if (r < s.reps && s.recoverSec) {
          steps.push({
            ...base,
            kind: "rest",
            durationSec: s.recoverSec,
            label: s.recoverLabel ?? "Récupération",
            round: r,
            totalRounds: s.reps,
            run: s.recoverPct ? { pct: s.recoverPct, showDistance: false } : undefined,
            nextLabel: `${repLabel} ${r + 1}/${s.reps}`,
          });
        }
      }
    } else {
      steps.push({
        ...base,
        kind: "work",
        durationSec: s.durationSec,
        label: s.label,
        run: { pct: s.pct, fixedPaceSecPerKm: s.fixedPaceSecPerKm, showDistance: false },
      });
    }
  });
  return steps;
}

export function buildTimeline(plan: SessionPlan, lookup: ExerciseLookup, opts: TimelineOptions = {}): TimelineStep[] {
  const transitionSec = opts.transitionSec ?? 10;
  const steps: TimelineStep[] = [];
  let blockIndex = 0;

  if (plan.runPlan) {
    steps.push(...runSteps(plan.runPlan, blockIndex));
    blockIndex++;
  }

  for (const block of plan.blocks) {
    const items = block.items;
    if (items.length === 0 || block.rounds < 1) {
      blockIndex++;
      continue;
    }
    const rounds = block.rounds;
    const common = { blockKind: block.kind, blockIndex, totalRounds: rounds, totalPositions: items.length };

    if (transitionSec > 0) {
      steps.push({
        ...common,
        kind: "transition",
        durationSec: transitionSec,
        label: BLOCK_LABELS[block.kind],
        round: 1,
        position: 1,
        nextExerciseId: items[0].exerciseId,
        nextLabel: exerciseName(lookup, items[0].exerciseId),
      });
    }

    for (let round = 1; round <= rounds; round++) {
      items.forEach((item, idx) => {
        const name = exerciseName(lookup, item.exerciseId);
        const parts = workParts(
          item,
          lookup[item.exerciseId]?.unilateral ?? false,
          block.workSec,
          round,
          rounds,
          block.unilateralMode,
        );
        for (const part of parts) {
          steps.push({
            ...common,
            kind: "work",
            durationSec: part.durationSec,
            label: part.side ? `${name} — ${sideLabel(part.side)}` : name,
            exerciseId: item.exerciseId,
            itemKey: item.key,
            side: part.side,
            round,
            position: idx + 1,
          });
        }

        const lastInRound = idx === items.length - 1;
        const lastRound = round === rounds;
        if (lastInRound && lastRound) return;
        const restSec = lastInRound ? block.restBetweenRoundsSec || block.restSec : block.restSec;
        if (restSec <= 0) return;
        const next = lastInRound ? items[0] : items[idx + 1];
        steps.push({
          ...common,
          kind: "rest",
          durationSec: restSec,
          label: lastInRound ? "Repos entre les tours" : "Repos",
          round,
          position: idx + 1,
          nextExerciseId: next.exerciseId,
          nextLabel: exerciseName(lookup, next.exerciseId),
        });
      });
    }
    blockIndex++;
  }
  return steps;
}

export function totalDurationSec(steps: readonly TimelineStep[]): number {
  return steps.reduce((sum, s) => sum + s.durationSec, 0);
}

export function estimateMinutes(plan: SessionPlan, lookup: ExerciseLookup): number {
  return Math.round(totalDurationSec(buildTimeline(plan, lookup)) / 60);
}

/** Index of the step active at `elapsedSec` from the start of `fromIndex` (used by the Player). */
export function locateStep(
  steps: readonly TimelineStep[],
  fromIndex: number,
  elapsedSec: number,
): { index: number; remainingSec: number; finished: boolean } {
  let i = fromIndex;
  let t = elapsedSec;
  while (i < steps.length && t >= steps[i].durationSec) {
    t -= steps[i].durationSec;
    i++;
  }
  if (i >= steps.length) return { index: steps.length - 1, remainingSec: 0, finished: true };
  return { index: i, remainingSec: steps[i].durationSec - t, finished: false };
}
