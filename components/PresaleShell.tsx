/**
 * The black page frame: logo, event details, hero panel, progress rail.
 *
 * Everything here is held still for the whole session. The event title in
 * particular stays on screen at all times — on the real site it is easy to lose
 * track of which sale you are even in once the queue card takes over, and
 * "am I in the right place" is a cheap anxiety to remove.
 */

import { useState, type ReactNode } from "react";
import { event } from "../config/prototypeConfig";
import StageStepper from "./StageStepper";

/** Public files live under the site's base path when published to GitHub Pages. */
const withBase = (src: string) => (src.startsWith("/") ? `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${src}` : src);

interface PresaleShellProps {
  currentStepIndex: number;
  /**
   * Seat selection uses Ticketmaster's shop header instead of the big hero:
   * the map needs the height, and the shop is where the real site switches too.
   */
  shop?: boolean;
  /** "Accessible Tickets" in the shop header turns on the ADA filter. */
  onAccessible?: () => void;
  accessibleOn?: boolean;
  children: ReactNode;
}

export default function PresaleShell({
  currentStepIndex,
  shop = false,
  onAccessible,
  accessibleOn = false,
  children,
}: PresaleShellProps) {
  const [infoOpen, setInfoOpen] = useState(false);

  if (shop) {
    return (
      <div className="shell shell--shop">
        <div className="topbar" aria-hidden="true" />
        <header className="shopbar">
          {event.heroImage && (
            <div className="shopbar__thumb" style={{ backgroundImage: `url(${withBase(event.heroImage)})` }} role="presentation" />
          )}
          <div className="shopbar__event">
            <div className="shopbar__line">
              <h2 className="shopbar__title">{event.title}</h2>
              <button
                type="button"
                className="shopbar__pill"
                aria-expanded={infoOpen}
                onClick={() => setInfoOpen((v) => !v)}
              >
                <span aria-hidden="true">ⓘ</span> More Info
              </button>
              {onAccessible && (
                <button
                  type="button"
                  className={`shopbar__pill ${accessibleOn ? "is-on" : ""}`}
                  aria-pressed={accessibleOn}
                  onClick={onAccessible}
                >
                  <span aria-hidden="true">♿</span> Accessible Tickets
                </button>
              )}
            </div>
            <p className="shopbar__meta">{event.date}</p>
            <p className="shopbar__meta shopbar__venue">{event.venue}</p>
          </div>
          <p className="logo shopbar__logo">ticketmaster</p>
          <Account />
        </header>

        {infoOpen && (
          <div className="shopinfo" role="region" aria-label="Event information">
            <p>
              <strong>{event.title}</strong> — {event.date}, {event.venue}.
            </p>
            <p>{event.moreInfo}</p>
            <button type="button" className="shopinfo__x" onClick={() => setInfoOpen(false)} aria-label="Close event information">
              ×
            </button>
          </div>
        )}

        <p className="shopnote">
          <strong>Important Info:</strong> {event.importantInfo}
        </p>

        {/* No progress rail here: once seats are open there is nothing left
            to wait for, and the map needs the height. */}
        <div className="shell__stage">{children}</div>
      </div>
    );
  }

  return (
    <div className="shell">
      {/* The thin brand-blue strip across the very top of the live page. */}
      <div className="topbar" aria-hidden="true" />
      <div className="shell__top">
        <header className="shell__header">
          <p className="logo">ticketmaster</p>

          <div className="event">
            <h2 className="event__title">{event.title}</h2>
            <p className="event__meta">{event.date}</p>
            <p className="event__meta">{event.venue}</p>
          </div>

          <Account />
        </header>

        {/* A real tour photo if one has been dropped in, otherwise a stylised
            stage-light panel. Same box either way, so the layout is identical
            with or without the asset. */}
        <div
          className={`hero ${event.heroImage ? "hero--photo" : "hero--stylised"}`}
          style={event.heroImage ? { backgroundImage: `url(${withBase(event.heroImage)})` } : undefined}
          role="presentation"
        >
          {!event.heroImage && <StageLights />}
          <div className="hero__fade" />
        </div>
      </div>

      <StageStepper currentIndex={currentStepIndex} />

      <div className="shell__stage">{children}</div>
    </div>
  );
}

/** The signed-in account: an outlined circle with the account's initial. */
function Account() {
  return (
    <button type="button" className="account" aria-label="My account">
      <span className="account__initial">{event.accountInitial}</span>
    </button>
  );
}

/** Placeholder artwork: a wash of stage light, in the hero's aspect. */
function StageLights() {
  return (
    <svg
      className="hero__art"
      viewBox="0 0 600 360"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id="glow" cx="50%" cy="18%" r="72%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.30" />
          <stop offset="55%" stopColor="#ffffff" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect width="600" height="360" fill="#0a0a0a" />
      <polygon points="300,0 170,360 250,360" fill="url(#beam)" />
      <polygon points="330,0 380,360 470,360" fill="url(#beam)" />
      <rect width="600" height="360" fill="url(#glow)" />

      {/* A sparse star field, echoing the backdrop in the reference shot. */}
      {STAR_POSITIONS.map(([cx, cy, r], i) => (
        <circle key={i} cx={cx} cy={cy} r={r} fill="#ffffff" opacity={0.10 + (i % 4) * 0.05} />
      ))}
    </svg>
  );
}

/** Fixed coordinates, so the backdrop is identical in every session recording. */
const STAR_POSITIONS: [number, number, number][] = [
  [70, 48, 7], [148, 96, 5], [232, 40, 9], [305, 112, 6], [392, 54, 8],
  [468, 118, 5], [540, 46, 7], [104, 176, 6], [200, 212, 8], [286, 180, 5],
  [368, 224, 7], [452, 186, 6], [528, 232, 8], [60, 268, 5], [168, 300, 7],
  [262, 272, 6], [350, 312, 5], [436, 282, 8], [520, 320, 6], [590, 160, 5],
];
