/**
 * The preferences panel — one component, two places.
 *
 *   wait — beside the card in the waiting room and queue, closed until the
 *          participant opens it, with the sound-alerts switch.
 *   shop — at the top of the seat list, collapsed to a one-line summary so the
 *          list keeps the room. Open it to adjust without leaving the list:
 *          there is no pop-up taking the participant away from shopping.
 *
 * One row per setting — an uppercase label on the left, the smallest control
 * that does the job on the right — and a footer with how many tickets match
 * and a reset. Changes apply at once; there is nothing to save.
 */

import { useEffect, useState } from "react";
import { ticketing } from "../config/prototypeConfig";
import { playAlert, unlockAudio } from "../lib/alerts";
import {
  LEVEL_LABELS,
  SORT_LABELS,
  applyPrefs,
  hasFilters,
  resetFilters,
  ticketTypesLabel,
  type TicketPrefs,
} from "../lib/preferences";
import { arenaAvailableCount, priceBounds, ticketsAvailable, type SortKey, type Tier } from "../lib/seatMapModel";
import TicketTypeMenu from "./TicketTypeMenu";
import { effectivePrefs, logEvent } from "../lib/harness";

interface PrefsPanelProps {
  prefs: TicketPrefs;
  onPrefs: (prefs: TicketPrefs) => void;
  variant: "wait" | "shop";
  /** Sound alerts row; only meaningful before seats open. */
  alerts?: { on: boolean; onChange: (on: boolean) => void };
  /** Bumped when seats change, so the ticket count stays live. */
  version?: number;
  /**
   * Before seats open: the sale's real ticket total (the queue card's
   * "Tickets Remaining"). The map is drawn at a smaller scale than the
   * stadium, so the count becomes this total times the share of the map's
   * open seats that match the preferences — the same figure the queue card
   * shows when nothing is filtered, and exactly the map's count at the front.
   */
  ticketsRemaining?: number;
  /**
   * Waiting room, first arrival: a tooltip pointing at the panel, suggesting
   * the participant set filters now. Goes away for good once they open the
   * panel or dismiss it (onHintDone).
   */
  hint?: boolean;
  onHintDone?: () => void;
}

const LEVELS: Tier[] = ["floor", "lower", "mid", "upper"];

/*
 * The ticket count is shown as a rough band, not an exact figure. In a big
 * sale the exact number ticks down several times a second, which reads as
 * pressure rather than information; a band only changes when the sale has
 * really moved.
 */
const BANDS = [50000, 40000, 30000, 20000, 10000, 5000, 2500, 1000, 500, 250, 100, 50];

function roughCount(n: number): string {
  if (n <= 0) return "No tickets left";
  for (const b of BANDS) {
    if (n > b) return `${b >= 1000 ? `${b / 1000}k` : b}+ tickets left`;
  }
  return "Under 50 tickets left";
}

export default function PrefsPanel({ prefs, onPrefs, variant, alerts, ticketsRemaining, hint = false, onHintDone }: PrefsPanelProps) {
  // Starts closed in both places: a participant opens it if they want it.
  const [open, setOpen] = useState(false);
  const [alertInfo, setAlertInfo] = useState(false);
  const set = (patch: Partial<TicketPrefs>) => onPrefs({ ...prefs, ...patch });

  const { min, max } = priceBounds();
  const step = ticketing.priceStep;
  const lo = prefs.minPrice ?? min;
  const hi = prefs.maxPrice ?? max;
  const pct = (v: number) => ((v - min) / (max - min)) * 100;

  const applied = effectivePrefs(prefs);
  const matching = ticketsAvailable(prefs.quantity, (l) => applyPrefs([l], applied).length > 0);
  const openSeats = arenaAvailableCount();
  const count =
    ticketsRemaining === undefined || openSeats === 0
      ? matching
      : Math.round((ticketsRemaining * matching) / openSeats);
  const summary = [
    `${prefs.quantity} ${prefs.quantity === 1 ? "Ticket" : "Tickets"}`,
    SORT_LABELS[prefs.sort],
    `$${lo}–$${hi}`,
    prefs.levels.length ? prefs.levels.map((l) => LEVEL_LABELS[l]).join(", ") : null,
    prefs.ticketTypes.length ? ticketTypesLabel(prefs.ticketTypes) : null,
    prefs.adaOnly ? "ADA" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section className={`pd pd--${variant} ${open ? "is-open" : ""} ${hint && !open ? "has-hint" : ""}`} aria-label={variant === "wait" ? "Ticket preferences" : "Filters"}>
      <button
        type="button"
        className="pd__head"
        aria-expanded={open}
        aria-controls={`pd-body-${variant}`}
        onClick={() => {
          if (hint) {
            logEvent("filter_hint_done", { via: "opened_panel" });
            onHintDone?.();
          }
          setOpen((v) => !v);
        }}
        aria-describedby={hint ? "pd-hint" : undefined}
      >
        <span className="pd__headtext">
          {variant === "wait" ? "Preferences" : "Filters"}
          {!open && variant === "shop" && <span className="pd__summary">{summary}</span>}
        </span>
        <svg className={`pd__chev ${open ? "is-open" : ""}`} viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
          <path d="M4 7l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {hint && !open && (
        <div className="pd__hint" id="pd-hint" role="note">
          <p className="pd__hinttext">
            <strong>Set your filters now.</strong> Pick quantity, price and seat level while you wait, so matching
            seats are ready the moment it&rsquo;s your turn.
          </p>
          <button
            type="button"
            className="pd__hintok"
            onClick={() => {
              logEvent("filter_hint_done", { via: "got_it" });
              onHintDone?.();
            }}
          >
            Got it
          </button>
        </div>
      )}

      {open && (
        <div className="pd__body" id={`pd-body-${variant}`}>
          <label className="pd__row">
            <span className="pd__label">Quantity</span>
            <select className="pd__pill" value={prefs.quantity} onChange={(e) => set({ quantity: Number(e.target.value) })}>
              {ticketing.quantityOptions.map((q) => (
                <option key={q} value={q}>
                  {q} {q === 1 ? "Ticket" : "Tickets"}
                </option>
              ))}
            </select>
          </label>

          <label className="pd__row">
            <span className="pd__label">Sort By</span>
            <select className="pd__pill" value={prefs.sort} onChange={(e) => set({ sort: e.target.value as SortKey })}>
              <option value="price">Cheapest</option>
              <option value="rating">Best Seats</option>
            </select>
          </label>

          <div className="pd__row">
            <span className="pd__label">Price</span>
            <div className="pd__price">
              <span className="pd__figure">
                <PriceInput
                  label="Minimum price"
                  value={lo}
                  onCommit={(v) => {
                    const c = Math.max(min, Math.min(v, hi - step));
                    set({ minPrice: c <= min ? null : c });
                  }}
                />
                <span aria-hidden="true">–</span>
                <PriceInput
                  label="Maximum price"
                  value={hi}
                  onCommit={(v) => {
                    const c = Math.min(max, Math.max(v, lo + step));
                    set({ maxPrice: c >= max ? null : c });
                  }}
                />
              </span>
              <div className="pd__range">
                <div className="pd__track" />
                <div className="pd__fill" style={{ left: `${pct(lo)}%`, right: `${100 - pct(hi)}%` }} />
                <input
                  type="range"
                  aria-label={`Minimum price, $${lo}`}
                  min={min}
                  max={max}
                  step={step}
                  value={lo}
                  onChange={(e) => {
                    const v = Math.min(Number(e.target.value), hi - step);
                    set({ minPrice: v <= min ? null : v });
                  }}
                />
                <input
                  type="range"
                  aria-label={`Maximum price, $${hi}`}
                  min={min}
                  max={max}
                  step={step}
                  value={hi}
                  onChange={(e) => {
                    const v = Math.max(Number(e.target.value), lo + step);
                    set({ maxPrice: v >= max ? null : v });
                  }}
                />
              </div>
            </div>
          </div>

          <div className="pd__row">
            <span className="pd__label">Location</span>
            <div className="pd__chips">
              {LEVELS.map((level) => {
                const on = prefs.levels.includes(level);
                return (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={on}
                    className={`pd__chip ${on ? "is-on" : ""}`}
                    onClick={() => set({ levels: on ? prefs.levels.filter((l) => l !== level) : [...prefs.levels, level] })}
                  >
                    {LEVEL_LABELS[level]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pd__row">
            <span className="pd__label">Ticket Types</span>
            <TicketTypeMenu selected={prefs.ticketTypes} onChange={(ids) => set({ ticketTypes: ids })} />
          </div>

          <div className="pd__row">
            <span className="pd__label">ADA Accessible</span>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.adaOnly}
              aria-label="ADA accessible seating only"
              className={`pd__switch ${prefs.adaOnly ? "is-on" : ""}`}
              onClick={() => set({ adaOnly: !prefs.adaOnly })}
            >
              <span className="pd__knob" />
            </button>
          </div>

          {alerts && (
            <div className="pd__row">
              <span className="pd__labelwrap">
                <span className="pd__label">Alerts</span>
                <button
                  type="button"
                  className="ttm__info pd__info"
                  aria-expanded={alertInfo}
                  aria-controls="pd-alerts-info"
                  aria-label="About alerts"
                  onClick={() => setAlertInfo((v) => !v)}
                >
                  i
                </button>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={alerts.on}
                aria-label="Sound alerts when the queue opens, near its end, and when seats open"
                className={`pd__switch ${alerts.on ? "is-on" : ""}`}
                onClick={() => {
                  // Turning alerts on must come from a click so the browser
                  // allows sound; the short note also proves the volume is up.
                  if (!alerts.on) {
                    unlockAudio();
                    playAlert("confirm");
                  }
                  alerts.onChange(!alerts.on);
                }}
              >
                <span className="pd__knob" />
              </button>
            </div>
          )}
          {alerts && alertInfo && (
            <p className="pd__note" id="pd-alerts-info">
              Need to step away during a long wait? Turn on alerts and we&rsquo;ll beep when it&rsquo;s almost your
              turn. Keep this tab open and your sound on.
            </p>
          )}

          <div className="pd__foot">
            {/* Plain status text, so it isn't read as a button. */}
            <span className="pd__avail" aria-live="polite">
              {roughCount(count)}
            </span>
            {/* Secondary and compact, so it isn't mistaken for applying the
                filters. Save is the primary action; changes already apply
                live, so all it really does is close the panel near the pointer. */}
            <button
              type="button"
              className="pd__reset"
              disabled={!hasFilters(prefs) && prefs.sort === "price"}
              onClick={() => onPrefs(resetFilters(prefs))}
            >
              Reset Filters
            </button>
            <button type="button" className="pd__save" onClick={() => setOpen(false)}>
              {variant === "wait" ? "Save" : "Save Filters"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * A dollar amount the participant can type, beside the slider. Typing is kept
 * local until Enter or leaving the field, so a half-typed "1" on the way to
 * "150" never filters the list; out-of-range values are clamped on commit.
 */
function PriceInput({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  const [editing, setEditing] = useState(false);
  // Follow the slider while the field isn't being typed in.
  useEffect(() => {
    if (!editing) setDraft(String(value));
  }, [value, editing]);

  const commit = () => {
    setEditing(false);
    const n = Math.round(Number(draft.replace(/[^0-9.]/g, "")));
    if (draft.trim() === "" || !Number.isFinite(n)) setDraft(String(value));
    else onCommit(n);
  };

  return (
    <span className="pd__money">
      <span aria-hidden="true">$</span>
      <input
        type="text"
        inputMode="numeric"
        className="pd__moneyin"
        aria-label={label}
        value={draft}
        onFocus={(e) => {
          setEditing(true);
          e.target.select();
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setDraft(String(value));
            setEditing(false);
            e.currentTarget.blur();
          }
        }}
      />
    </span>
  );
}
