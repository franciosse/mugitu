"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { locateStep, type TimelineStep } from "@/lib/domain/timeline";

export type TimerStatus = "ready" | "running" | "paused" | "finished";

export interface TimerSnapshot {
  index: number;
  remainingSec: number;
  status: TimerStatus;
}

interface Callbacks {
  onStepChange?: (index: number) => void;
  onCountdown?: (secondsLeft: number) => void;
  onFinish?: () => void;
}

const TICK_MS = 100;

/**
 * Timestamp-based timer: the current step is always derived from `performance.now()` minus the
 * step start time, never from accumulated intervals, so it cannot drift (even if the tab is throttled).
 */
export function useSessionTimer(steps: readonly TimelineStep[], callbacks: Callbacks) {
  const engine = useRef({ index: 0, startedAt: 0, pausedElapsedMs: 0, lastCountdown: -1, startedSessionAt: 0 });
  const cbs = useRef(callbacks);
  const stepsRef = useRef(steps);
  const [snapshot, setSnapshot] = useState<TimerSnapshot>({
    index: 0,
    remainingSec: steps[0]?.durationSec ?? 0,
    status: "ready",
  });

  useEffect(() => {
    cbs.current = callbacks;
    stepsRef.current = steps;
  });

  const update = useCallback(() => {
    const e = engine.current;
    const list = stepsRef.current;
    const elapsed = (performance.now() - e.startedAt) / 1000;
    const loc = locateStep(list, e.index, elapsed);
    if (loc.finished) {
      e.index = list.length - 1;
      setSnapshot({ index: e.index, remainingSec: 0, status: "finished" });
      cbs.current.onFinish?.();
      return;
    }
    if (loc.index !== e.index) {
      // Move the anchor to the exact theoretical start of the new step (no drift).
      let skippedSec = 0;
      for (let i = e.index; i < loc.index; i++) skippedSec += list[i].durationSec;
      e.startedAt += skippedSec * 1000;
      e.index = loc.index;
      e.lastCountdown = -1;
      cbs.current.onStepChange?.(loc.index);
    }
    const secs = Math.ceil(loc.remainingSec);
    if (secs >= 1 && secs <= 3 && secs !== e.lastCountdown && list[e.index].durationSec > 3) {
      e.lastCountdown = secs;
      cbs.current.onCountdown?.(secs);
    }
    setSnapshot({ index: e.index, remainingSec: loc.remainingSec, status: "running" });
  }, []);

  useEffect(() => {
    if (snapshot.status !== "running") return;
    const id = setInterval(update, TICK_MS);
    const onVisible = () => document.visibilityState === "visible" && update();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [snapshot.status, update]);

  const goTo = useCallback((index: number, keepPaused: boolean) => {
    const list = stepsRef.current;
    const i = Math.max(0, Math.min(list.length - 1, index));
    const e = engine.current;
    e.index = i;
    e.startedAt = performance.now();
    e.pausedElapsedMs = 0;
    e.lastCountdown = -1;
    cbs.current.onStepChange?.(i);
    setSnapshot({ index: i, remainingSec: list[i].durationSec, status: keepPaused ? "paused" : "running" });
  }, []);

  const start = useCallback(() => {
    engine.current.startedSessionAt = Date.now();
    goTo(0, false);
  }, [goTo]);

  const pause = useCallback(() => {
    const e = engine.current;
    e.pausedElapsedMs = performance.now() - e.startedAt;
    setSnapshot((s) => ({ ...s, status: "paused" }));
  }, []);

  const resume = useCallback(() => {
    const e = engine.current;
    e.startedAt = performance.now() - e.pausedElapsedMs;
    setSnapshot((s) => ({ ...s, status: "running" }));
  }, []);

  const next = useCallback(() => {
    const e = engine.current;
    if (e.index >= stepsRef.current.length - 1) {
      setSnapshot((s) => ({ ...s, remainingSec: 0, status: "finished" }));
      cbs.current.onFinish?.();
      return;
    }
    goTo(e.index + 1, snapshot.status === "paused");
  }, [goTo, snapshot.status]);

  const prev = useCallback(() => {
    const e = engine.current;
    const paused = snapshot.status === "paused";
    const elapsedMs = paused ? e.pausedElapsedMs : performance.now() - e.startedAt;
    // Restart the current step if it has been running for more than 3 s, else go back one step.
    goTo(elapsedMs > 3000 ? e.index : e.index - 1, paused);
  }, [goTo, snapshot.status]);

  /** Real elapsed time since start, pauses included. */
  const sessionElapsedSec = useCallback(
    () => (engine.current.startedSessionAt ? Math.round((Date.now() - engine.current.startedSessionAt) / 1000) : 0),
    [],
  );

  return { ...snapshot, start, pause, resume, next, prev, sessionElapsedSec };
}
