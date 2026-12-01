/**
 * "Almost sold out" / "Sold out" — the sale's own news, on the seat map and
 * at checkout.
 *
 * Almost sold out is an inline banner. Sold out is an overlay over the whole
 * page: it is the moment the sale ends, so it interrupts rather than waiting to
 * be noticed. Either way it says what the news means for the participant
 * specifically: if they have seats held, selling out does not touch them, and
 * that is the first thing they need to hear. Dismissible, but a new state
 * (almost -> sold out) brings it back.
 */

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

export type SaleState = "open" | "almost" | "soldOut";

interface SaleNoticeProps {
  state: SaleState;
  /** Seats left on sale, for the "almost" wording. */
  seatsLeft: number;
  /** Whether the participant has seats in their cart. */
  holding: boolean;
  /** Wheelchair spaces are still on sale after general seating sold out. */
  accessibleLeft?: boolean;
  onDismiss: () => void;
}

export default function SaleNotice({ state, seatsLeft, holding, accessibleLeft = false, onDismiss }: SaleNoticeProps) {
  if (state === "open") return null;
  if (state === "soldOut")
    return <SoldOutOverlay holding={holding} accessibleLeft={accessibleLeft} onDismiss={onDismiss} />;

  const text = holding
    ? `Only ${seatsLeft} seat${seatsLeft === 1 ? "" : "s"} left. Your held seats are safe.`
    : `Only ${seatsLeft} seat${seatsLeft === 1 ? "" : "s"} left.`;

  return (
    <div className="salenote" role="status">
      <span className="salenote__text">
        <strong className="salenote__title">Almost Sold Out</strong> {text}
      </span>
      <button type="button" className="salenote__x" onClick={onDismiss} aria-label="Dismiss">
        ×
      </button>
    </div>
  );
}

function SoldOutOverlay({
  holding,
  accessibleLeft,
  onDismiss,
}: {
  holding: boolean;
  accessibleLeft: boolean;
  onDismiss: () => void;
}) {
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    btnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  // Portalled to <body> so no animated (transformed) ancestor can trap the
  // fixed-position overlay inside itself.
  return createPortal(
    <div className="overlay soldout">
      <div
        className="soldout__card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="soldout-title"
        aria-describedby="soldout-body"
      >
        <span className="soldout__badge" aria-hidden="true">
          !
        </span>
        <h2 className="soldout__title" id="soldout-title">
          Sold Out
        </h2>
        <p className="soldout__body" id="soldout-body">
          {holding
            ? "General seating has now sold out, but your held seats are still yours. Finish checkout before your hold ends."
            : accessibleLeft
              ? "General seating for this event has now sold out. Some accessible seating is still available."
              : "Every seat for this event has now been sold."}
        </p>
        <button type="button" className="btn btn--big" ref={btnRef} onClick={onDismiss}>
          OK
        </button>
      </div>
    </div>,
    document.body
  );
}
