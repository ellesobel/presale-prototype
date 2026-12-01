/**
 * Ticket Types dropdown, modelled on the real filter: a blue pill that opens a
 * menu of two groups — regular tickets and VIP packages — each with Select All
 * and Clear All, a checkbox per type, and an (i) that explains the type in one
 * line. Nothing checked means every type, which is what the pill says: "All".
 */

import { useEffect, useRef, useState } from "react";
import { TICKET_TYPES, normaliseTypes, ticketTypesLabel } from "../lib/preferences";

interface TicketTypeMenuProps {
  selected: string[];
  onChange: (ids: string[]) => void;
}

const GROUPS = [
  { id: "standard", title: "Ticket Types", icon: "dot" },
  { id: "vip", title: "VIP Tickets", icon: "star" },
] as const;

export default function TicketTypeMenu({ selected, onChange }: TicketTypeMenuProps) {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  // Where the menu opens and how tall it may be, measured on opening so it
  // always fits inside the window: the page itself never scrolls.
  const [place, setPlace] = useState<{ up: boolean; maxHeight: number }>({ up: false, maxHeight: 320 });
  const ref = useRef<HTMLDivElement>(null);

  const toggleOpen = () => {
    if (!open && ref.current) {
      const r = ref.current.getBoundingClientRect();
      const below = window.innerHeight - r.bottom - 16;
      const above = r.top - 16;
      const up = below < 260 && above > below;
      setPlace({ up, maxHeight: Math.max(160, Math.min(320, up ? above : below)) });
    }
    setOpen((v) => !v);
  };

  // Close on a click outside or Escape, as a dropdown should.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const set = (ids: string[]) => onChange(normaliseTypes(ids));
  const toggle = (id: string) =>
    set(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <div className="ttm" ref={ref}>
      <button
        type="button"
        className="pd__pill"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={toggleOpen}
      >
        {ticketTypesLabel(selected)}
      </button>

      {open && (
        <div
          className={`ttm__menu ${place.up ? "is-up" : ""}`}
          style={{ maxHeight: place.maxHeight }}
          role="group"
          aria-label="Ticket types"
        >
          {GROUPS.map((group) => {
            const types = TICKET_TYPES.filter((t) => t.group === group.id);
            const ids: string[] = types.map((t) => t.id);
            return (
              <section key={group.id} className="ttm__group">
                <h3 className="ttm__title">
                  <span className={`ttm__icon ttm__icon--${group.icon}`} aria-hidden="true">
                    {group.icon === "star" ? "★" : ""}
                  </span>
                  {group.title}
                </h3>
                <p className="ttm__all">
                  <button type="button" onClick={() => set([...selected, ...ids])}>
                    Select All
                  </button>
                  <span aria-hidden="true"> | </span>
                  <button
                    type="button"
                    className="is-quiet"
                    onClick={() => set(selected.filter((x) => !ids.includes(x)))}
                  >
                    Clear All
                  </button>
                </p>
                <ul className="ttm__list">
                  {types.map((t) => (
                    <li key={t.id} className="ttm__item">
                      <label className="ttm__check">
                        <input type="checkbox" checked={selected.includes(t.id)} onChange={() => toggle(t.id)} />
                        <span>{t.name}</span>
                      </label>
                      <button
                        type="button"
                        className="ttm__info"
                        aria-expanded={info === t.id}
                        aria-label={`About ${t.name}`}
                        onClick={() => setInfo(info === t.id ? null : t.id)}
                      >
                        i
                      </button>
                      {info === t.id && <p className="ttm__desc">{t.info}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
