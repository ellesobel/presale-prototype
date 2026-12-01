/**
 * The presale checklist, to the left of the card in the waiting
 * room.
 *
 * A dropdown matching the Preferences one on the right: a white "Presale
 * Checklist" bar that opens to the list. Closed by default so it doesn't
 * compete with the card; the bar itself says whether everything is ready.
 * Every item is shown already ticked: the prototype has no sign-in, presale
 * registration or payment setup, so it assumes the participant has done all
 * three.
 *
 * Opening and closing it is logged in a test session (whether participants
 * look for it is part of the filters task).
 */

import { useState } from "react";
import { checklist } from "../config/prototypeConfig";
import { logEvent } from "../lib/harness";

export default function PresaleChecklist() {
  const [open, setOpen] = useState(false);

  return (
    <section className="pd pd--wait ckl" aria-label="Presale checklist">
      <button
        type="button"
        className="pd__head"
        aria-expanded={open}
        aria-controls="checklist-body"
        onClick={() => {
          logEvent(open ? "checklist_close" : "checklist_open");
          setOpen((v) => !v);
        }}
      >
        <span className="pd__headtext">
          {checklist.title}
          <VerifiedSeal />
        </span>
        <svg className={`pd__chev ${open ? "is-open" : ""}`} viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
          <path d="M4 7l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div className="pd__body ckl__body" id="checklist-body">
          <ul className="checklist__list">
            {checklist.items.map((item) => (
              <li key={item.id} className="checklist__item is-done">
                {/* Looks editable (hover and press states, an "Edit" cue) so the
                    list reads as account settings, not a to-do list to tick.
                    The prototype has nothing to edit, so a click only logs. */}
                <button
                  type="button"
                  className="ckl__row"
                  onClick={() => logEvent("checklist_edit_click", { item: item.id })}
                >
                  <span className="checklist__mark" aria-hidden="true">
                    <svg viewBox="0 0 16 16" width="10" height="10" focusable="false">
                      <path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <span className="checklist__label">
                    {item.label}
                    {item.detail && <span className="checklist__detail"> {item.detail}</span>}
                  </span>
                  <span className="sr-only"> — done</span>
                  <span className="ckl__edit" aria-hidden="true">
                    Edit
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="checklist__ready is-shown">{checklist.readyText}</p>
        </div>
      )}
    </section>
  );
}

/** A blue verified seal with a white check: everything on the list is done. */
function VerifiedSeal() {
  // Twelve-point scalloped seal around the centre (12, 12).
  const points: string[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (Math.PI * 2 * i) / 24 - Math.PI / 2;
    const r = i % 2 === 0 ? 11 : 9.2;
    points.push(`${(12 + r * Math.cos(a)).toFixed(2)},${(12 + r * Math.sin(a)).toFixed(2)}`);
  }
  return (
    <svg className="ckl__seal" viewBox="0 0 24 24" width="20" height="20" role="img" aria-label="All set">
      <polygon points={points.join(" ")} fill="#026CDF" strokeLinejoin="round" />
      <path d="M7.4 12.3l3 3 6.2-6.4" fill="none" stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
