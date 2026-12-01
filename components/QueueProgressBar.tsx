/**
 * The blue progress bar with the ticketmaster "t" knob riding along it.
 *
 * Kept almost exactly as the original draws it — it is the most recognisable
 * element on the queue screen and the one thing users reported reading first.
 * The two additions are informational, not decorative: the bar carries real
 * progressbar semantics for assistive tech, and the knob glides rather than
 * steps.
 *
 * The clock updates the progress four times a second. A CSS transition
 * restarted on every update made the knob lurch: each one re-eased from zero
 * speed. Instead, the drawn position chases the real one every animation frame
 * with exponential smoothing, written straight to the DOM so React does not
 * re-render 60 times a second. A steadily moving target gives a steadily
 * moving knob, and a big jump still eases in over a fraction of a second.
 */

import { useEffect, useRef } from "react";

/** Seconds for the drawn position to close ~63% of the gap to the real one. */
const SMOOTHING = 0.35;

interface QueueProgressBarProps {
  /** 0 -> 1. */
  progress: number;
  /** Spoken description of the position, e.g. "50 people ahead of you". */
  label: string;
}

export default function QueueProgressBar({ progress, label }: QueueProgressBarProps) {
  const pct = Math.min(100, Math.max(0, progress * 100));

  const fillRef = useRef<HTMLDivElement>(null);
  const target = useRef(pct);
  const shown = useRef(pct);
  target.current = pct;

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = performance.now();

    const draw = (value: number) => {
      // The knob rides inside the fill, pinned to its end, so one width
      // moves both: they can never drift apart by a rounding pixel.
      if (fillRef.current) fillRef.current.style.width = `${value}%`;
    };

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const gap = target.current - shown.current;
      shown.current =
        reduce || Math.abs(gap) < 0.01 ? target.current : shown.current + gap * (1 - Math.exp(-dt / SMOOTHING));
      draw(shown.current);
      raf = requestAnimationFrame(frame);
    };

    draw(shown.current);
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      className="qbar"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-valuetext={label}
    >
      <div className="qbar__track" />

      {/* The knob is a child of the fill, centred on its end at 0% and 100%
          alike, so the bar and the "t" are always in step. */}
      <div className="qbar__fill" ref={fillRef}>
      <div className="qbar__knob">
        {/* The ticketmaster "t": the stem rises above the crossbar, otherwise
            the glyph reads as a tau. */}
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" focusable="false">
          <path
            d="M7.6 8.6h8.8M12.2 4.2v11.1a2.5 2.5 0 0 0 2.5 2.5h1.7"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
      </div>
    </div>
  );
}
