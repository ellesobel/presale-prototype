/**
 * What the shapes on the map mean.
 *
 * Permanent rather than a tooltip. The map uses several states and a user who
 * has to rediscover which is which every time they look is paying for it in
 * exactly the currency this project is trying to save.
 */

import RatingKey from "./RatingKey";

interface SeatLegendProps {
  /** Include "Held for you" — only relevant once something is in the cart. */
  showHeld?: boolean;
  /** Include "Your pick" — off on the view-only map, where nothing can be picked. */
  showPick?: boolean;
  /** The seat-rating colour key underneath; the shop shows it beside the map instead. */
  showRating?: boolean;
}

export default function SeatLegend({ showHeld = false, showPick = true, showRating = true }: SeatLegendProps) {
  return (
    <>
    <ul className="legend" aria-label="Map key">
      <li className="legend__item">
        <span className="legend__swatch legend__swatch--available" aria-hidden="true" />
        Available
      </li>
      <li className="legend__item">
        <span className="legend__swatch legend__swatch--held" aria-hidden="true" />
        In someone&apos;s cart
      </li>
      <li className="legend__item">
        <span className="legend__swatch legend__swatch--sold" aria-hidden="true" />
        Sold
      </li>
      {showPick && (
        <li className="legend__item">
          <span className="legend__swatch legend__swatch--pick" aria-hidden="true" />
          Your pick
        </li>
      )}
      {showHeld && (
        <li className="legend__item">
          <span className="legend__swatch legend__swatch--mine" aria-hidden="true" />
          Held for you
        </li>
      )}
    </ul>
    {showRating && <RatingKey />}
    </>
  );
}
