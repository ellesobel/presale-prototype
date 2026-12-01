/**
 * The bar that drops in at the top once the status card has scrolled out of
 * view, as on the live page — so a participant looking at the seat map never
 * loses track of where they are in line.
 *
 * It carries the concert, the figures from the card (the countdown before the
 * queue; time left and ticket odds in it), the queue ID, and a button back up
 * to the card.
 */

import { event, queueSim } from "../config/prototypeConfig";

interface StickyQueueBarProps {
  shown: boolean;
  stats: { value: string; label: string }[];
  onTop: () => void;
}

export default function StickyQueueBar({ shown, stats, onTop }: StickyQueueBarProps) {
  return (
    <div className={`qsticky ${shown ? "is-shown" : ""}`} aria-hidden={!shown}>
      <p className="logo qsticky__logo">ticketmaster</p>

      <div className="qsticky__event">
        <p className="qsticky__title">{event.title}</p>
        <p className="qsticky__meta">{event.date}</p>
      </div>

      <dl className="qsticky__stats">
        {stats.map((s) => (
          <div className="qsticky__stat" key={s.label}>
            <dd className="qsticky__value">{s.value}</dd>
            <dt className="qsticky__label">{s.label}</dt>
          </div>
        ))}
      </dl>

      <p className="qsticky__id">QUEUE ID: {queueSim.queueId}</p>

      <button type="button" className="qsticky__top" onClick={onTop} aria-label="Back to the top" tabIndex={shown ? 0 : -1}>
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
          <path d="M4 13l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}
