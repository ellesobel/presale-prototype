/**
 * The sale tips as an overlay pop-up, carrying the carousel from the live
 * presale page (six tips, three per page, arrows and dots).
 *
 * It opens over the page when the participant enters the waiting room, and the
 * card's "?" brings it back at any stage. X, Escape or a click on the backdrop
 * closes it.
 */

import { useEffect, useRef } from "react";
import type { Notice } from "../config/prototypeConfig";
import TipsCarousel from "./TipsCarousel";

interface NoticeOverlayProps {
  notices: Notice[];
  /**
   * Countdown shown above the pop-up. The overlay covers the card's own clock,
   * so without this the participant has to dismiss the tips to find out how
   * long they have left.
   */
  timer?: { value: string; label: string } | null;
  onDismiss: () => void;
}

export default function NoticeOverlay({ notices, timer, onDismiss }: NoticeOverlayProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  return (
    <div className="overlay" onClick={onDismiss}>
      {timer && (
        <div className="overlay__timer">
          <span className="overlay__timer-value">{timer.value}</span>
          <span className="overlay__timer-label">{timer.label}</span>
        </div>
      )}
      <div
        className="tipsmodal"
        role="dialog"
        aria-modal="true"
        aria-label="Sale tips"
        ref={panelRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="pop__close" aria-label="Close" onClick={onDismiss}>
          <svg viewBox="0 0 16 16" width="17" height="17" aria-hidden="true" focusable="false">
            <path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
        <TipsCarousel notices={notices} />
      </div>
    </div>
  );
}
