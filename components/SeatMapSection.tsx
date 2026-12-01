/**
 * The bottom of the waiting room and queue pages, as on the live site:
 * scroll down past the card to a "Seat Map" panel, then the FAQ panel, then
 * the footer.
 *
 * Before the queue opens the map is a static grey venue plan. Once the queue
 * starts it becomes the real seat map in view-only mode: it zooms down to
 * individual seats and shows the sale live — seats going into carts and
 * selling as the people ahead buy — with a banner saying nothing can be
 * picked yet.
 */

import { useState } from "react";
import { MIX_BOXES, STAGE, allSections, ARENA } from "../lib/seatMapModel";
import ArenaMap from "./tickets/ArenaMap";
import SeatLegend from "./tickets/SeatLegend";

const NONE = new Set<string>();

interface SeatMapSectionProps {
  /** True once the queue has started: the live, view-only map. */
  live: boolean;
  /** Group size from preferences, for greying sections on the live map. */
  quantity: number;
  onOpenFaq: () => void;
}

export default function SeatMapSection({ live, quantity, onOpenFaq }: SeatMapSectionProps) {
  const [focusId, setFocusId] = useState<string | null>(null);

  return (
    <div className="below" id="seat-map">
      <section className="below__block" aria-labelledby="seatmap-title">
        <h2 className="below__title" id="seatmap-title">
          Seat Map
        </h2>
        <div className="below__panel seatmap">
          {live ? (
            <>
              <p className="seatmap__viewonly" role="note">
                View Mode Only
              </p>
              <div className="seatmap__canvas">
                <ArenaMap
                  readOnly
                  quantity={quantity}
                  focusId={focusId}
                  onFocus={setFocusId}
                  pickIds={NONE}
                  heldIds={NONE}
                  onSeatClick={() => {}}
                />
              </div>
              <SeatLegend showPick={false} />
            </>
          ) : (
            <>
              <StaticVenueMap />
              <p className="seatmap__hint">Live seat availability appears here once the queue opens.</p>
            </>
          )}
          <p className="seatmap__note">
            Seating charts show the venue&apos;s general layout at this time. For some events, the layout and specific
            seat locations may change without notice.
          </p>
        </div>
      </section>

      <section className="below__block" aria-labelledby="faq-title">
        <h2 className="below__title" id="faq-title">
          FAQ
        </h2>
        <div className="below__panel faq">
          <FaqArt />
          <div className="faq__text">
            <p className="faq__kicker">Frequently Asked Questions</p>
            <p className="faq__body">
              Have questions about the queue process? Our FAQ answers the most common questions about the sale.
            </p>
          </div>
          <button type="button" className="faq__btn" onClick={onOpenFaq}>
            See FAQ
          </button>
        </div>
      </section>

      <footer className="pagefoot">
        <p className="logo pagefoot__logo">ticketmaster</p>
        <p className="pagefoot__text">
          By continuing past this page, you agree to our <span className="pagefoot__link">Terms of Use</span>.{" "}
          <span className="pagefoot__link">Manage my cookies and ad choices.</span>
        </p>
        <p className="pagefoot__copy">© Ticketmaster. All rights reserved.</p>
      </footer>
    </div>
  );
}

/** The venue plan before the sale: every section in one grey, numbered. */
function StaticVenueMap() {
  return (
    <svg
      className="staticmap"
      viewBox={`0 0 ${ARENA.width} ${ARENA.height}`}
      role="img"
      aria-label="MetLife Stadium seating chart, end stage"
    >
      <path d={STAGE.path} fill="#111111" />
      <rect x={STAGE.porch.x + 1} y={STAGE.porch.y + 1} width={STAGE.porch.w - 2} height={STAGE.porch.h - 2} fill="none" stroke="#ffffff" />
      <text
        className="staticmap__stage"
        textAnchor="middle"
        transform={`translate(${STAGE.box.x + STAGE.box.w / 2 + 6} ${STAGE.box.y + STAGE.box.h / 2}) rotate(-90)`}
      >
        STAGE
      </text>
      {MIX_BOXES.map((m, i) => (
        <rect key={i} x={m.x} y={m.y} width={m.w} height={m.h} fill="#d9d9d9" />
      ))}
      {allSections().map((s) => (
        <g key={s.id}>
          <path d={s.path} fill="#6b6b6b" stroke="#ffffff" strokeWidth="1" />
          <text x={s.label.x} y={s.label.y} textAnchor="middle" className={`staticmap__label ${s.id.length > 3 ? "is-long" : ""}`}>
            {s.id.includes(" ")
              ? s.id.split(" ").map((w, i) => (
                  <tspan key={w} x={s.label.x} dy={i === 0 ? -4 : 9}>
                    {w}
                  </tspan>
                ))
              : s.id}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** Two speech bubbles, a question and an "i", in the house illustration style. */
function FaqArt() {
  return (
    <svg className="faq__art" viewBox="0 0 120 84" width="150" height="105" aria-hidden="true" focusable="false">
      <rect x="0" y="6" width="40" height="7" fill="#111111" />
      <path d="M60 4a30 26 0 1 1 6 51l10 14-20-11A30 26 0 0 1 60 4Z" fill="#111111" />
      <text x="72" y="44" textAnchor="middle" fontSize="38" fontWeight="800" fill="#ffffff">
        ?
      </text>
      <path d="M44 32a22 20 0 1 1-6 38l-10 12 2-16A22 20 0 0 1 44 32Z" fill="#024ddf" stroke="#ffffff" strokeWidth="3" />
      <text x="44" y="64" textAnchor="middle" fontSize="28" fontWeight="800" fill="#ffffff">
        i
      </text>
      <rect x="74" y="76" width="46" height="7" fill="#024ddf" />
    </svg>
  );
}
