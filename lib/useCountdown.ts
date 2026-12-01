/**
 * A countdown that obeys the moderator's speed setting.
 *
 * Same approach as the stage machine: elapsed time is accumulated from
 * Date.now() deltas rather than counted in ticks, so a backgrounded tab catches
 * up instead of silently pausing someone's checkout hold.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { timing } from "../config/prototypeConfig";

export interface Countdown {
  /** Seconds left. Counts down only while running. */
  remaining: number;
  running: boolean;
  /** True once it has run all the way out. */
  expired: boolean;
  start: () => void;
  stop: () => void;
  /** Back to the full duration, stopped. */
  reset: () => void;
  /** Runs out now (test harness: "end hold early"). */
  expire: () => void;
}

export function useCountdown(totalSeconds: number, speed: number): Countdown {
  const [remaining, setRemaining] = useState(totalSeconds);
  const [running, setRunning] = useState(false);

  const speedRef = useRef(speed);
  const runningRef = useRef(running);
  const lastTickRef = useRef<number | null>(null);

  speedRef.current = speed;
  runningRef.current = running;

  useEffect(() => {
    lastTickRef.current = Date.now();

    const id = window.setInterval(() => {
      const now = Date.now();
      const last = lastTickRef.current ?? now;
      lastTickRef.current = now;

      if (!runningRef.current) return;

      const delta = ((now - last) / 1000) * speedRef.current;
      setRemaining((prev) => {
        const next = prev - delta;
        if (next <= 0) {
          // Stop at zero rather than going negative, and stop the clock so the
          // expiry only fires once.
          runningRef.current = false;
          setRunning(false);
          return 0;
        }
        return next;
      });
    }, timing.tickMs);

    return () => window.clearInterval(id);
  }, []);

  const start = useCallback(() => {
    lastTickRef.current = Date.now();
    setRunning(true);
  }, []);

  const stop = useCallback(() => setRunning(false), []);

  const reset = useCallback(() => {
    lastTickRef.current = Date.now();
    setRemaining(totalSeconds);
    setRunning(false);
  }, [totalSeconds]);

  const expire = useCallback(() => {
    runningRef.current = false;
    setRunning(false);
    setRemaining(0);
  }, []);

  return {
    remaining,
    running,
    expired: remaining <= 0,
    start,
    stop,
    expire,
    reset,
  };
}
