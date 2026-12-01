/**
 * The results panel to the right of the map, in Ticketmaster's shop layout:
 * a count at the top, the filters right beneath it, then listing rows — thumbnail, "Sec · Row", rating and ticket type, the price
 * in blue on the right.
 *
 * The filters are the same panel the participant set while waiting, collapsed
 * to a one-line summary. Opening it changes the list in place: no pop-up, so
 * adjusting a filter never takes the participant away from the seats. The map
 * is never filtered.
 *
 * Each listing is a real run of adjacent seats on the map; hovering one points
 * it out there. The "All In" pricing line sits at the bottom.
 */

import { useEffect, useState } from "react";
import { effectivePrefs, logEvent, useSettings } from "../../lib/harness";
import { applyPrefs, hasFilters, resetFilters, ticketTypeName, type TicketPrefs } from "../../lib/preferences";
import { listingsFor, type Listing } from "../../lib/seatMapModel";
import PrefsPanel from "../PrefsPanel";
import ArenaThumb from "./ArenaThumb";
import RatingChip from "./RatingChip";

interface ListingSidebarProps {
  prefs: TicketPrefs;
  onPrefs: (prefs: TicketPrefs) => void;
  /** Narrows the list to one section, set only by clicking that section on the map. */
  sectionFilter: string | null;
  onClearSection: () => void;
  activeListingId: string | null;
  onPick: (listing: Listing) => void;
  /** Hovering or focusing a listing points it out on the map; null when it leaves. */
  onHover: (listing: Listing | null) => void;
  /** Test harness (task 3, before the friend's message): label wheelchair spaces as ordinary seats. */
  concealAda?: boolean;
  /** Bumped whenever seats change so the list re-derives. */
  version: number;
}

const MAX_SHOWN = 60;

export default function ListingSidebar({
  prefs,
  onPrefs,
  sectionFilter,
  onClearSection,
  activeListingId,
  onPick,
  onHover,
  concealAda = false,
  version,
}: ListingSidebarProps) {
  // Test harness: "slow" holds the previous results on screen for a delay;
  // "ignore one" leaves one filter out of the results. Both off normally.
  const settings = useSettings();
  const slow = settings.filters.mode === "slow";
  const [lagged, setLagged] = useState(prefs);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (!slow) {
      setLagged(prefs);
      setPending(false);
      return;
    }
    if (JSON.stringify(lagged) === JSON.stringify(prefs)) return;
    setPending(true);
    const id = window.setTimeout(() => {
      setLagged(prefs);
      setPending(false);
    }, settings.filters.delayMs);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs, slow, settings.filters.delayMs]);
  const applied = effectivePrefs(slow ? lagged : prefs);

  const all = applyPrefs(listingsFor(applied.quantity, applied.sort), applied);
  const listings = sectionFilter ? all.filter((l) => l.sectionId === sectionFilter) : all;
  const shown = listings.slice(0, MAX_SHOWN);

  return (
    <aside className="side" aria-label="Ticket listings">
      <div className="side__head">
        {/* One count, at the top: "Showing 60 of 264" once the list is capped. */}
        <h2 className="side__count">
          {listings.length > MAX_SHOWN
            ? `Showing ${MAX_SHOWN} of ${listings.length.toLocaleString("en-US")} Results`
            : `${listings.length.toLocaleString("en-US")} Result${listings.length === 1 ? "" : "s"}`}
        </h2>
        {sectionFilter && (
          <button type="button" className="fchip" onClick={onClearSection}>
            Sec {sectionFilter}
            <span aria-hidden="true"> ×</span>
            <span className="sr-only"> — show all sections</span>
          </button>
        )}
      </div>

      <PrefsPanel prefs={prefs} onPrefs={onPrefs} variant="shop" version={version} />

      {pending && (
        <p className="side__pending" role="status">
          <span className="side__spinner" aria-hidden="true" /> Updating results…
        </p>
      )}

      {shown.length === 0 ? (
        <div className="side__empty">
          {/* Narrowed to one section but there are matches elsewhere: say so and
              offer the way out, rather than a dead end. */}
          {sectionFilter && all.length > 0 ? (
            <>
              <p>
                None in Sec {sectionFilter} match{hasFilters(prefs) ? " your filters" : ""} —{" "}
                {all.length.toLocaleString("en-US")} {all.length === 1 ? "listing" : "listings"} in other sections.
              </p>
              <button
                type="button"
                className="pd__reset"
                onClick={() => {
                  logEvent("show_all_sections", { from: sectionFilter });
                  onClearSection();
                }}
              >
                Show all sections
              </button>
            </>
          ) : (
            <p>
              No {prefs.quantity} seats together match
              {sectionFilter ? ` in section ${sectionFilter}` : ""}
              {hasFilters(prefs) ? " your filters" : ""} right now. The map still shows every seat.
            </p>
          )}
          {hasFilters(prefs) && !(sectionFilter && all.length > 0) && (
            <button type="button" className="pd__reset" onClick={() => onPrefs(resetFilters(prefs))}>
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <ul className={`side__list ${pending ? "is-pending" : ""}`} onMouseLeave={() => onHover(null)}>
          {shown.map((listing) => (
            <li key={listing.id}>
              <button
                type="button"
                className={`lst ${activeListingId === listing.id ? "is-active" : ""}`}
                onClick={() => onPick(listing)}
                onMouseEnter={() => onHover(listing)}
                onFocus={() => onHover(listing)}
                onBlur={() => onHover(null)}
              >
                <ArenaThumb sectionId={listing.sectionId} />
                <span className="lst__where">
                  <strong className="lst__section">
                    Sec {listing.sectionId} • Row {listing.row}
                  </strong>
                  {/* Rating and ticket type on one line: the badge's colour and
                      number carry the rating, so it doesn't need a word too. */}
                  <span className="lst__meta">
                    <RatingChip rating={listing.rating} />
                    <span className={`lst__type ${listing.ticketType.startsWith("vip") ? "is-vip" : ""}`}>
                      {listing.ada && !concealAda ? "Accessible Seating" : ticketTypeName(listing.ticketType)}
                    </span>
                  </span>
                </span>
                <span className="lst__price">${listing.price.toFixed(2)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {settings.filters.feesIncluded && (
        <p className="side__allin">
          <strong>We&apos;re All In:</strong> Prices include fees and taxes.
        </p>
      )}
    </aside>
  );
}
