/**
 * "What to Expect" — the dialog behind the card's "?" button, modelled on the
 * live queue page: a white panel with a large heading, the stages as a
 * numbered list (blue numbered circles), a scrolling body, and a blue Close
 * button in the footer. Below the stages, what "Your Ticket Odds" means.
 */

import { useEffect, useRef } from "react";
import { ticketOddsExplainer, whatToExpect } from "../config/prototypeConfig";

interface WhatToExpectProps {
  onClose: () => void;
}

export default function WhatToExpect({ onClose }: WhatToExpectProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="expect"
        role="dialog"
        aria-modal="true"
        aria-labelledby="expect-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="expect__title" id="expect-title">
          What to Expect
        </h2>

        <div className="expect__scroll">
        <ol className="expect__list">
          {whatToExpect.map((step, i) => (
            <li className="expect__step" key={step.title}>
              <span className="expect__num" aria-hidden="true">
                {i + 1}
              </span>
              <div>
                <h3 className="expect__head">{step.title}</h3>
                <p className="expect__body">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>

        {/* Not a stage, so outside the numbered list: what the queue's odds mean. */}
        <section className="expect__extra" aria-labelledby="expect-odds">
          <span className="expect__num expect__num--pct" aria-hidden="true">
            %
          </span>
          <div>
            <h3 className="expect__head" id="expect-odds">
              {ticketOddsExplainer.title}
            </h3>
            {ticketOddsExplainer.body.map((para) => (
              <p className="expect__body" key={para}>
                {para}
              </p>
            ))}
          </div>
        </section>
        </div>

        <div className="expect__foot">
          <button type="button" className="btn btn--big expect__close" ref={closeRef} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
