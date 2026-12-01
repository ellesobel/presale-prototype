/**
 * Seat-quality rating beside each listing.
 *
 * The idea comes from TickPick's ratings, but drawn in Ticketmaster's system:
 * one blue, with the number and a plain word ("Great view") instead of five
 * different colours to learn. The colour code would have to be remembered; the
 * word is just read.
 */

import type { Rating } from "../../lib/seatMapModel";

interface RatingChipProps {
  rating: Rating;
  /** Include the word, for roomier spots like the cart bar. */
  withWord?: boolean;
}

export const RATING_WORDS: Record<number, string> = {
  5: "Excellent view",
  4: "Great view",
  3: "Good view",
  2: "Fair view",
  1: "Limited view",
};

/**
 * One colour per rating, shared by the badge and the map's section fills so a
 * section and its listings read as the same thing. Dark enough to carry the
 * map's white section labels.
 */
export const RATING_COLORS: Record<number, string> = {
  5: "#0b7a3b", // green
  4: "#0b7285", // teal: far enough from 5's green to tell apart at a glance
  3: "#9a6700", // amber
  2: "#c2410c", // orange
  1: "#a1124b", // raspberry: clear of 2's orange
};

/**
 * A section with this many seats or fewer left (and still enough together for
 * the group) is drawn as a pale tint of its colour: almost sold out. Absolute,
 * not a share: by the time seats open most sections are down to a few percent,
 * so a percentage would pale nearly the whole map.
 */
export const ALMOST_GONE_SEATS = 4;

/** The rating star, shared by the badge and the map's colour key. */
export const STAR_PATH = "M6 .9l1.6 3.2 3.5.5-2.5 2.5.6 3.5L6 9l-3.2 1.6.6-3.5L.9 4.6l3.5-.5z";

export default function RatingChip({ rating, withWord = false }: RatingChipProps) {
  return (
    <span className={`rchip rchip--${rating}`} title={RATING_WORDS[rating]}>
      <svg className="rchip__star" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true" focusable="false">
        {/* Nudged down so the star's visual centre is the box's centre. */}
        <path
          d={STAR_PATH}
          transform="translate(0 0.25)"
          fill="currentColor"
        />
      </svg>
      <span className="rchip__num">{rating}</span>
      {withWord && <span className="rchip__word">{RATING_WORDS[rating]}</span>}
      <span className="sr-only"> out of 5 — {RATING_WORDS[rating]}</span>
    </span>
  );
}
