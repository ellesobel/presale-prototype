/**
 * The white card with the blue top rule.
 *
 * Matches the reference: centred all-caps heading, a circled "?" in the
 * top-right corner, the stage's contents beneath, a hairline rule, and a small
 * centred line of grey text at the foot. No subtitle, no labelled buttons.
 */

import type { ReactNode } from "react";

interface StatusCardProps {
  title: string;
  /** The small grey line under the rule — the queue ID on the queue screen. */
  footNote?: string;
  /** Seat selection needs room for a map and a sidebar; same frame, wider. */
  wide?: boolean;
  onOpenHelp: () => void;
  children: ReactNode;
}

export default function StatusCard({ title, footNote, wide, onOpenHelp, children }: StatusCardProps) {
  return (
    <section className={`card ${wide ? "card--wide" : ""}`} aria-labelledby="card-title">
      <button type="button" className="card__help" onClick={onOpenHelp} aria-label="What to expect">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="M9.4 9.3a2.7 2.7 0 1 1 3.3 2.7v1.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <circle cx="12" cy="16.9" r="1.05" fill="currentColor" />
        </svg>
      </button>

      <h1 className="card__title" id="card-title">
        {title}
      </h1>

      <div className="card__body">{children}</div>

      {footNote && (
        <footer className="card__foot">
          <p className="card__footnote">{footNote}</p>
        </footer>
      )}
    </section>
  );
}
