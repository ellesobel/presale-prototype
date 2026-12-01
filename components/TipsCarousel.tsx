/**
 * The sale tips, as the real presale page shows them: a dark band with three
 * tips side by side, blue square arrows to page through, and dots underneath.
 *
 * Six tips over two pages. The left arrow is hidden on the first page and
 * the right arrow on the last, as on the live site. Shown inside the
 * <NoticeOverlay /> pop-up.
 */

import { forwardRef, useState } from "react";
import { NOTICES_PER_PAGE, type Notice } from "../config/prototypeConfig";
import NoticeIcon from "./NoticeIcon";

interface TipsCarouselProps {
  notices: Notice[];
}

const TipsCarousel = forwardRef<HTMLElement, TipsCarouselProps>(function TipsCarousel({ notices }, ref) {
  const pages: Notice[][] = [];
  for (let i = 0; i < notices.length; i += NOTICES_PER_PAGE) pages.push(notices.slice(i, i + NOTICES_PER_PAGE));

  const [page, setPage] = useState(0);
  const last = pages.length - 1;

  return (
    <section
      className="tips"
      aria-roledescription="carousel"
      aria-label="Sale tips"
      ref={ref}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") setPage((p) => Math.min(last, p + 1));
        else if (e.key === "ArrowLeft") setPage((p) => Math.max(0, p - 1));
      }}
    >
      <div className="tips__row">
        <div className="tips__nav">
          {page > 0 && (
            <button type="button" className="tips__arrow" aria-label="Previous tips" onClick={() => setPage(page - 1)}>
              <Arrow flip />
            </button>
          )}
        </div>

        {/* Keyed by page so each page fades in rather than swapping in one frame. */}
        <ul className="tips__page" key={page} aria-live="polite">
          {pages[page].map((n) => (
            <li className="tip" key={n.id}>
              <span className="tip__art">
                <NoticeIcon icon={n.icon} />
              </span>
              <span className="tip__text">
                <h3 className="tip__title">{n.title}</h3>
                <p className="tip__body">{n.body}</p>
              </span>
            </li>
          ))}
        </ul>

        <div className="tips__nav">
          {page < last && (
            <button type="button" className="tips__arrow" aria-label="Next tips" onClick={() => setPage(page + 1)}>
              <Arrow />
            </button>
          )}
        </div>
      </div>

      <div className="tips__dots">
        {pages.map((_, i) => (
          <button
            key={i}
            type="button"
            className={`tips__dot ${i === page ? "is-active" : ""}`}
            aria-label={`Tips page ${i + 1} of ${pages.length}`}
            aria-current={i === page ? "true" : undefined}
            onClick={() => setPage(i)}
          />
        ))}
      </div>
    </section>
  );
});

export default TipsCarousel;

function Arrow({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="26"
      height="26"
      aria-hidden="true"
      focusable="false"
      style={flip ? { transform: "scaleX(-1)" } : undefined}
    >
      <path d="M3 12h17M13 5l7 7-7 7" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
