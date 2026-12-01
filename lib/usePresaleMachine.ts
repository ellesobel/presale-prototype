/**
 * The stage machine and the clock that drives it.
 *
 * One real interval ticks the whole prototype. Elapsed time is accumulated from
 * Date.now() deltas rather than counted in ticks, so a backgrounded tab (where
 * browsers throttle timers to once a second or slower) catches up instead of
 * falling behind — which matters, because a participant who switches away and
 * back must not find the queue frozen where they left it.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { timing } from "../config/prototypeConfig";

export type Stage = "waiting" | "queue" | "tickets";

export interface MachineState {
  stage: Stage;
  /** Simulated seconds spent in the current stage. */
  stageElapsed: number;
  /** Simulated seconds since the session began, for session logging. */
  totalElapsed: number;
}

export const INITIAL: MachineState = {
  stage: "waiting",
  stageElapsed: 0,
  totalElapsed: 0,
};

/** How long each stage lasts, or null if it ends on user action instead. */
function stageDuration(stage: Stage): number | null {
  switch (stage) {
    case "waiting":
      return timing.waitingRoomSeconds;
    case "queue":
      return timing.queueSeconds;
    case "tickets":
      return null; // Stage 3 is user-driven; the clock stops advancing stages.
  }
}

function nextStage(stage: Stage): Stage {
  switch (stage) {
    case "waiting":
      return "queue";
    case "queue":
      return "tickets";
    case "tickets":
      return "tickets";
  }
}

/**
 * Pure reducer: push the machine forward by `delta` simulated seconds.
 *
 * Recursive so that one very large delta — the tab was hidden for a minute —
 * rolls through as many stage boundaries as it should, instead of parking on
 * the first one and silently losing the remainder.
 */
export function advance(state: MachineState, delta: number): MachineState {
  if (delta <= 0) return state;

  const elapsed = state.stageElapsed + delta;
  const total = state.totalElapsed + delta;
  const duration = stageDuration(state.stage);

  if (duration === null || elapsed < duration) {
    return { ...state, stageElapsed: elapsed, totalElapsed: total };
  }

  const carry = elapsed - duration;
  const moved: MachineState = {
    stage: nextStage(state.stage),
    stageElapsed: 0,
    totalElapsed: total - carry,
  };
  return advance(moved, carry);
}

export interface PresaleMachine extends MachineState {
  /** Seconds remaining in the current stage, or null for user-driven stages. */
  stageRemaining: number | null;
  speed: number;
  paused: boolean;
  /** Increments on every reset, so session-scoped UI can clear itself. */
  sessionKey: number;
  setSpeed: (speed: number) => void;
  setPaused: (paused: boolean) => void;
  /** Jump straight to the end of the current stage. */
  skipStage: () => void;
  /** Jump to any stage, for spot-checking one screen during a session. */
  goToStage: (stage: Stage) => void;
  /** Return the whole prototype to its first-run state. */
  reset: () => void;
}

export function usePresaleMachine(): PresaleMachine {
  const [state, setState] = useState<MachineState>(INITIAL);
  const [speed, setSpeedState] = useState<number>(timing.speedMultiplier);
  const [paused, setPausedState] = useState(false);
  const [sessionKey, setSessionKey] = useState(0);

  // Read inside the interval callback, which is created once and would
  // otherwise close over the first render's values forever.
  const speedRef = useRef(speed);
  const pausedRef = useRef(paused);
  const lastTickRef = useRef<number | null>(null);

  speedRef.current = speed;
  pausedRef.current = paused;

  useEffect(() => {
    lastTickRef.current = Date.now();

    const tick = () => {
      const now = Date.now();
      const last = lastTickRef.current ?? now;
      lastTickRef.current = now;

      // Pausing still advances the reference point, so unpausing resumes from
      // now rather than replaying the whole paused interval in one jump.
      if (pausedRef.current) return;

      const delta = ((now - last) / 1000) * speedRef.current;
      setState((prev) => advance(prev, delta));
    };

    const id = window.setInterval(tick, timing.tickMs);

    // Chrome throttles timers in hidden tabs to as little as once a minute. The
    // accumulated time is never lost, but the screen would not catch up until
    // the next throttled tick — so a participant returning to the tab could sit
    // looking at a finished countdown. Tick the moment the tab is visible.
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const setSpeed = useCallback((next: number) => {
    // Accumulating elapsed time (rather than counting down to a fixed deadline)
    // means a mid-session speed change takes effect from this moment on and
    // never rewrites time already spent.
    setSpeedState(next);
  }, []);

  const setPaused = useCallback((next: boolean) => {
    lastTickRef.current = Date.now();
    setPausedState(next);
  }, []);

  const skipStage = useCallback(() => {
    setState((prev) => {
      const duration = stageDuration(prev.stage);
      if (duration === null) return prev;
      return advance(prev, duration - prev.stageElapsed + 0.001);
    });
  }, []);

  const goToStage = useCallback((stage: Stage) => {
    setState({ stage, stageElapsed: 0, totalElapsed: 0 });
  }, []);

  const reset = useCallback(() => {
    lastTickRef.current = Date.now();
    setState(INITIAL);
    setSpeedState(timing.speedMultiplier);
    setPausedState(false);
    setSessionKey((k) => k + 1);
  }, []);

  const duration = stageDuration(state.stage);

  return {
    ...state,
    stageRemaining: duration === null ? null : Math.max(0, duration - state.stageElapsed),
    speed,
    paused,
    sessionKey,
    setSpeed,
    setPaused,
    skipStage,
    goToStage,
    reset,
  };
}
