/**
 * "Sells out in ~9:35" — the estimate in the shop's top row.
 *
 * Recomputing the estimate from the sales rate every market tick made it lurch
 * by tens of seconds at a time, which reads as broken rather than as an
 * estimate. So this is a countdown with a conscience: it ticks down one second
 * per second, and every `checkEvery` seconds it compares itself with the
 * market and corrects — but by no more than `maxNudge` seconds, so the
 * participant sees a steady count with an occasional small step back or skip
 * ahead, the way a real estimate behaves.
 *
 * Its own component and its own interval, so the per-second update re-renders
 * only this line, not the map and the seat list.
 */

import { useEffect, useRef, useState } from "react";
import { timing } from "../../config/prototypeConfig";
import { formatClock } from "../../lib/formatTime";

interface SellOutClockProps {
  /** Latest market-based estimate in seconds, or null before there is one. */
  estimate: () => number | null;
  /** Moderator speed, so the count obeys it like every other clock. */
  speed: number;
}

/** How often, in simulated seconds, the count is checked against the market. */
const CHECK_EVERY = 10;
/**
 * How far a single correction may move the count: at least MIN_NUDGE seconds,
 * or this share of the gap, whichever is bigger. Small gaps still show as a
 * gentle step; a big one (the sale slowed right down) closes within a few
 * checks instead of the count running out while plenty of seats remain.
 */
const MIN_NUDGE = 4;
const NUDGE_SHARE = 0.35;

export default function SellOutClock({ estimate, speed }: SellOutClockProps) {
  const [shown, setShown] = useState<number | null>(null);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    let value: number | null = null;
    let sinceCheck = 0;
    let last = Date.now();

    const id = window.setInterval(() => {
      const now = Date.now();
      const delta = ((now - last) / 1000) * speedRef.current;
      last = now;

      if (value === null) {
        // Start from the first estimate the market can give.
        const first = estimate();
        if (first !== null) value = first;
      } else {
        value = Math.max(0, value - delta);
        sinceCheck += delta;
        if (sinceCheck >= CHECK_EVERY) {
          sinceCheck = 0;
          const target = estimate();
          if (target !== null) {
            const diff = Math.round(target - value);
            const limit = Math.max(MIN_NUDGE, Math.abs(diff) * NUDGE_SHARE);
            if (Math.abs(diff) >= 1) value += Math.max(-limit, Math.min(limit, diff));
          }
        }
      }

      // Re-render only when the whole-second figure changes.
      const next = value === null ? null : Math.ceil(value);
      setShown((prev) => (prev === next ? prev : next));
    }, timing.tickMs);

    return () => window.clearInterval(id);
  }, [estimate]);

  return (
    <span className="sellout" aria-label="Estimated time until sold out">
      {/* Run down but not sold out yet: say so rather than "~0:00". */}
      {shown === 0 ? (
        <>
          Sells out <strong>any moment</strong>
        </>
      ) : (
        <>
          Sells out in <strong>{shown === null ? "…" : `~${formatClock(shown)}`}</strong>
        </>
      )}
    </span>
  );
}
