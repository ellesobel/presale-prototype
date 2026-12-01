/**
 * Dialogs the test harness can put in front of the participant. Written in
 * the site's own voice — nothing here mentions testing.
 *
 *   SeatTakenDialog   — task 2, "modal" notification style.
 *   FriendMessage     — task 3's scripted interruption: a text from the
 *                       friend, styled as a phone notification so it reads as
 *                       part of the story rather than a site error.
 */

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

function Dialog({ label, onClose, children, className }: { label: string; onClose: () => void; children: ReactNode; className: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div className="overlay hdlg">
      <div className={className} role="alertdialog" aria-modal="true" aria-label={label} ref={ref}>
        {children}
      </div>
    </div>,
    document.body
  );
}

export function SeatTakenDialog({
  message,
  alternative,
  onAccept,
  onClose,
}: {
  message: string;
  /** "Sec 113 • Row C", when similar seats are being offered. */
  alternative: string | null;
  onAccept: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog label="Seats unavailable" onClose={onClose} className="hdlg__card">
      <h2 className="hdlg__title">Seats Unavailable</h2>
      <p className="hdlg__body">{message}</p>
      {alternative && <p className="hdlg__alt">Similar seats are available: {alternative}</p>}
      <div className="hdlg__actions">
        {alternative ? (
          <>
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Keep Looking
            </button>
            <button type="button" className="btn btn--big" onClick={onAccept}>
              Select Similar Seats
            </button>
          </>
        ) : (
          <button type="button" className="btn btn--big" onClick={onClose}>
            OK
          </button>
        )}
      </div>
    </Dialog>
  );
}

export function FriendMessage({ sender, message, onClose }: { sender: string; message: string; onClose: () => void }) {
  return (
    <Dialog label={`Message from ${sender}`} onClose={onClose} className="hmsg">
      <p className="hmsg__app">Messages · now</p>
      <p className="hmsg__from">{sender}</p>
      <p className="hmsg__bubble">{message}</p>
      <button type="button" className="hmsg__ok" onClick={onClose}>
        OK
      </button>
    </Dialog>
  );
}
