"use client";

import {
  Mic,
  MicOff,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Smartphone,
  Volume2,
  VolumeX,
  Wind,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { SwapButton } from "@/components/swap-button";
import { FeedbackForm, type RatableItem } from "@/components/feedback-form";
import { Button } from "@/components/ui/button";
import type { ExerciseCard } from "@/lib/data/sessions";
import { distanceM, formatDistance, resolveTarget } from "@/lib/domain/pace";
import { totalDurationSec, type TimelineStep } from "@/lib/domain/timeline";
import { BLOCK_LABELS } from "@/lib/domain/types";
import { formatClock, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Signals } from "./signals";
import { useSessionTimer } from "./use-session-timer";
import { useWakeLock } from "./use-wake-lock";

export interface PlayerProps {
  sessionId: string;
  title: string;
  steps: TimelineStep[];
  exercises: Record<string, ExerciseCard>;
  alternatives: Record<string, ExerciseCard[]>;
  ratableItems: RatableItem[];
  isRun: boolean;
  vmaKmh: number;
  settings: { soundOn: boolean; voiceOn: boolean; vibrationOn: boolean };
}

const PHASE_LABEL: Record<TimelineStep["kind"], string> = {
  work: "Effort",
  rest: "Repos",
  transition: "Prépare-toi",
};

const PHASE_CLASS: Record<TimelineStep["kind"], string> = {
  work: "bg-effort text-effort-foreground",
  rest: "bg-rest text-rest-foreground",
  transition: "bg-transition text-transition-foreground",
};

function sideText(side?: "left" | "right") {
  return side === "left" ? "Côté gauche" : side === "right" ? "Côté droit" : null;
}

function announce(step: TimelineStep): string {
  if (step.kind === "work") return step.label.replace(" — ", ", ");
  if (step.kind === "transition") return `${step.label}. Ensuite : ${step.nextLabel ?? ""}`;
  return step.nextLabel ? `Repos. Ensuite : ${step.nextLabel}` : "Repos";
}

export function Player(props: PlayerProps) {
  const router = useRouter();
  const [steps, setSteps] = useState(props.steps);
  const [sound, setSound] = useState(props.settings.soundOn);
  const [voice, setVoice] = useState(props.settings.voiceOn);
  const [vibration, setVibration] = useState(props.settings.vibrationOn);
  const [elapsedAtFinish, setElapsedAtFinish] = useState<number | null>(null);
  const signals = useRef<Signals | null>(null);
  const total = useMemo(() => totalDurationSec(steps), [steps]);

  useEffect(() => {
    signals.current ??= new Signals();
    signals.current.sound = sound;
    signals.current.voice = voice;
    signals.current.vibration = vibration;
  }, [sound, voice, vibration]);

  // Keep the page available offline once opened (served by the service worker cache).
  useEffect(() => {
    if (typeof caches === "undefined") return;
    caches
      .open("mugitu-pages")
      .then((cache) => cache.add(window.location.href))
      .catch(() => {});
  }, []);

  const timer = useSessionTimer(steps, {
    onStepChange: (i) => {
      const s = steps[i];
      signals.current?.phase(s.kind);
      signals.current?.speak(announce(s));
    },
    onCountdown: () => signals.current?.tick(),
    onFinish: () => {
      signals.current?.finish();
      signals.current?.speak("Séance terminée. Bravo !");
      setElapsedAtFinish(timer.sessionElapsedSec());
    },
  });

  const active = timer.status === "running" || timer.status === "paused";
  useWakeLock(active);

  const step = steps[timer.index];
  const exercise = step?.exerciseId ? props.exercises[step.exerciseId] : undefined;
  const next = step?.nextExerciseId ? props.exercises[step.nextExerciseId] : undefined;
  const elapsedInSession =
    steps.slice(0, timer.index).reduce((t, s) => t + s.durationSec, 0) + (step ? step.durationSec - timer.remainingSec : 0);

  function begin() {
    signals.current?.unlock();
    document.documentElement.requestFullscreen?.().catch(() => {});
    timer.start();
  }

  function quit() {
    if (active && !window.confirm("Quitter la séance en cours ?")) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    router.push(`/session/${props.sessionId}`);
  }

  function onSwapped(itemKey: string, oldId: string, ex: ExerciseCard) {
    setSteps((prev) =>
      prev.map((s) => {
        if (s.itemKey === itemKey) {
          const side = sideText(s.side);
          return { ...s, exerciseId: ex.id, label: side ? `${ex.name} — ${side.toLowerCase()}` : ex.name };
        }
        if (s.nextExerciseId === oldId) return { ...s, nextExerciseId: ex.id, nextLabel: ex.name };
        return s;
      }),
    );
  }

  // ───────────── Ready screen ─────────────
  if (timer.status === "ready") {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-background p-6" data-testid="player-ready">
        <div className="flex justify-end">
          <Button variant="ghost" size="icon-touch" onClick={quit} aria-label="Quitter">
            <X />
          </Button>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <p className="text-sm uppercase tracking-widest text-muted-foreground">Mode séance</p>
          <h1 className="text-3xl font-extrabold">{props.title}</h1>
          <p className="text-lg text-muted-foreground">
            {formatDuration(total)} · {steps.filter((s) => s.kind === "work").length} étapes d&apos;effort
          </p>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Smartphone className="size-4" aria-hidden /> Pose le téléphone, l&apos;écran restera allumé.
          </p>
          <div className="mt-4 grid w-full max-w-sm grid-cols-3 gap-2">
            <ToggleButton on={sound} onClick={() => setSound((v) => !v)} label="Sons" iconOn={Volume2} iconOff={VolumeX} />
            <ToggleButton on={voice} onClick={() => setVoice((v) => !v)} label="Voix" iconOn={Mic} iconOff={MicOff} />
            <ToggleButton on={vibration} onClick={() => setVibration((v) => !v)} label="Vibreur" iconOn={Smartphone} iconOff={Smartphone} />
          </div>
        </div>
        <Button size="xl" className="h-20 w-full text-2xl" onClick={begin} data-testid="player-start">
          <Play className="size-8" aria-hidden /> C&apos;est parti
        </Button>
      </div>
    );
  }

  // ───────────── Finished screen ─────────────
  if (timer.status === "finished") {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-background" data-testid="player-finished">
        <div className="mx-auto max-w-xl p-6 pb-16">
          <div className="mb-8 text-center">
            <p className="text-6xl" aria-hidden>
              🎉
            </p>
            <h1 className="mt-2 text-3xl font-extrabold">Bravo !</h1>
            <p className="mt-1 text-muted-foreground">
              Séance terminée en {formatDuration(elapsedAtFinish ?? total)}
            </p>
          </div>
          <FeedbackForm
            sessionId={props.sessionId}
            items={props.ratableItems}
            isRun={props.isRun}
            initial={{ durationSec: elapsedAtFinish ?? total }}
          />
        </div>
      </div>
    );
  }

  // ───────────── Running / paused ─────────────
  const target = step.run ? resolveTarget(props.vmaKmh, step.run.pct, step.run.fixedPaceSecPerKm) : null;
  const repDistance =
    step.run?.showDistance && step.kind === "work"
      ? step.run.fixedPaceSecPerKm
        ? (step.durationSec / step.run.fixedPaceSecPerKm) * 1000
        : distanceM(props.vmaKmh, (step.run.pct.pctMin + step.run.pct.pctMax) / 2, step.durationSec)
      : null;
  const side = sideText(step.side);
  const showProgress = step.blockKind !== "run" ? step.totalRounds > 1 || step.totalPositions > 1 : step.totalRounds > 1;
  const swapAlternatives = step.itemKey ? props.alternatives[step.itemKey] : undefined;

  return (
    <div
      className={cn("fixed inset-0 z-50 flex flex-col select-none", PHASE_CLASS[step.kind])}
      data-testid="player"
      data-phase={step.kind}
    >
      {/* Global progress */}
      <div className="h-2 w-full bg-black/20" aria-hidden>
        <div className="h-full bg-current opacity-60" style={{ width: `${Math.min(100, (elapsedInSession / total) * 100)}%` }} />
      </div>

      <header className="flex items-center justify-between gap-2 px-4 pt-3">
        <div className="min-w-0 text-sm font-semibold uppercase tracking-wide opacity-80">
          <span>{BLOCK_LABELS[step.blockKind]}</span>
          {showProgress ? (
            <span data-testid="player-progress">
              {" "}
              ·{" "}
              {step.blockKind === "run"
                ? `${step.round}/${step.totalRounds}`
                : `Tour ${step.round}/${step.totalRounds} · Exo ${step.position}/${step.totalPositions}`}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 gap-1">
          <Button
            variant="ghost"
            size="icon-touch"
            className="text-current hover:bg-black/10"
            onClick={() => setSound((v) => !v)}
            aria-label={sound ? "Couper le son" : "Activer le son"}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </Button>
          <Button
            variant="ghost"
            size="icon-touch"
            className="text-current hover:bg-black/10"
            onClick={() => setVoice((v) => !v)}
            aria-label={voice ? "Couper la voix" : "Activer la voix"}
          >
            {voice ? <Mic /> : <MicOff />}
          </Button>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 overflow-hidden px-5 text-center">
        <p className="text-2xl font-black uppercase tracking-[0.3em]" data-testid="player-phase">
          {timer.status === "paused" ? "Pause" : PHASE_LABEL[step.kind]}
        </p>
        <p
          className="font-black leading-none tabular-nums text-[clamp(7rem,34vh,24rem)]"
          data-testid="player-countdown"
          aria-live="off"
        >
          {formatClock(timer.remainingSec)}
        </p>

        {step.kind === "work" ? (
          <>
            <h1 className="text-[clamp(2rem,7vw,3.5rem)] font-extrabold leading-tight" data-testid="player-exercise">
              {exercise?.name ?? step.label}
            </h1>
            {side ? <p className="rounded-full bg-black/15 px-4 py-1 text-xl font-bold">{side}</p> : null}
            {exercise ? (
              <ul className="mt-2 space-y-1 text-xl font-medium leading-snug">
                {exercise.cues.map((c) => (
                  <li key={c}>{c}</li>
                ))}
                <li className="flex items-start justify-center gap-2 text-lg opacity-85">
                  <Wind className="mt-1 size-5 shrink-0" aria-hidden /> {exercise.breathing}
                </li>
              </ul>
            ) : null}
          </>
        ) : (
          <>
            {step.kind === "transition" ? <h1 className="text-3xl font-extrabold">{step.label}</h1> : null}
            {step.nextLabel ? (
              <div className="mt-2" data-testid="player-next">
                <p className="text-lg font-semibold uppercase tracking-wide opacity-80">Ensuite</p>
                <p className="text-[clamp(1.75rem,6vw,3rem)] font-extrabold leading-tight">{next?.name ?? step.nextLabel}</p>
                {next ? <p className="mt-1 text-lg opacity-85">{next.cues[0]}</p> : null}
              </div>
            ) : step.kind === "rest" ? (
              <p className="text-3xl font-bold">{step.label}</p>
            ) : null}
          </>
        )}

        {target ? (
          <div className="mt-3 rounded-2xl bg-black/15 px-6 py-3">
            <p className="font-mono text-4xl font-black">{target.paceLabel}</p>
            <p className="text-lg font-semibold opacity-85">
              {target.speedLabel}
              {repDistance ? ` · ≈ ${formatDistance(repDistance)}` : ""}
            </p>
          </div>
        ) : null}
        {step.note ? <p className="text-lg opacity-85">{step.note}</p> : null}
      </main>

      <footer className="pb-safe grid gap-2 px-3 pt-2 pb-3">
        <div className="grid grid-cols-3 gap-2">
          <ControlButton onClick={timer.prev} label="Précédent" testId="player-prev">
            <SkipBack className="size-8" />
          </ControlButton>
          {timer.status === "paused" ? (
            <ControlButton onClick={timer.resume} label="Reprendre" strong testId="player-resume">
              <Play className="size-10" />
            </ControlButton>
          ) : (
            <ControlButton onClick={timer.pause} label="Pause" strong testId="player-pause">
              <Pause className="size-10" />
            </ControlButton>
          )}
          <ControlButton onClick={timer.next} label="Suivant" testId="player-next-step">
            <SkipForward className="size-8" />
          </ControlButton>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {swapAlternatives?.length && step.itemKey && step.exerciseId ? (
            <SwapButton
              itemId={step.itemKey}
              currentName={exercise?.name ?? step.label}
              alternatives={swapAlternatives}
              onSwapped={(ex) => onSwapped(step.itemKey!, step.exerciseId!, ex)}
              trigger={
                <button className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-black/15 text-lg font-semibold active:bg-black/25">
                  <Repeat className="size-6" aria-hidden /> Changer
                </button>
              }
            />
          ) : (
            <span />
          )}
          <button
            onClick={quit}
            className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-black/15 text-lg font-semibold active:bg-black/25"
            data-testid="player-quit"
          >
            <X className="size-6" aria-hidden /> Quitter
          </button>
        </div>
      </footer>
    </div>
  );
}

function ControlButton({
  onClick,
  label,
  strong,
  children,
  testId,
}: {
  onClick: () => void;
  label: string;
  strong?: boolean;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      data-testid={testId}
      className={cn(
        "flex h-20 items-center justify-center rounded-2xl transition-transform active:scale-95",
        strong ? "bg-black/30" : "bg-black/15",
      )}
    >
      {children}
    </button>
  );
}

function ToggleButton({
  on,
  onClick,
  label,
  iconOn: IconOn,
  iconOff: IconOff,
}: {
  on: boolean;
  onClick: () => void;
  label: string;
  iconOn: typeof Volume2;
  iconOff: typeof Volume2;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "flex h-16 flex-col items-center justify-center gap-1 rounded-xl border text-sm font-medium",
        on ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted-foreground line-through",
      )}
    >
      {on ? <IconOn className="size-5" aria-hidden /> : <IconOff className="size-5" aria-hidden />}
      {label}
    </button>
  );
}
