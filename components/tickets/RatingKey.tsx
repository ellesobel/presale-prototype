/**
 * What the section colours on the map mean: the seat rating, as on the
 * listings' badges (a star in each rating's colour), plus the pale tint of a
 * section that is almost sold out. Under the map in the queue; on the left
 * edge of the shop map.
 */

import { ALMOST_GONE_SEATS, RATING_COLORS, RATING_WORDS, STAR_PATH } from "./RatingChip";

function Star({ color, faded = false }: { color: string; faded?: boolean }) {
  return (
    <svg className="ratingkey__star" viewBox="0 0 12 12" width="14" height="14" aria-hidden="true" focusable="false">
      <path
        d={STAR_PATH}
        transform="translate(0 0.25)"
        fill={faded ? `${color}33` : color}
      />
    </svg>
  );
}

export default function RatingKey({ side = false }: { side?: boolean }) {
  return (
    <ul className={`ratingkey ${side ? "ratingkey--side" : ""}`} aria-label="Section colours: seat rating">
      <li className="ratingkey__title">Seat rating</li>
      {[5, 4, 3, 2, 1].map((r) => (
        <li key={r} className="ratingkey__item" title={RATING_WORDS[r]}>
          <Star color={RATING_COLORS[r]} />
          {r}
          <span className="sr-only"> — {RATING_WORDS[r]}</span>
        </li>
      ))}
      <li className="ratingkey__item is-faded" title={`${ALMOST_GONE_SEATS} or fewer seats left`}>
        <Star color="#646a73" faded />
        Almost sold out
      </li>
    </ul>
  );
}
