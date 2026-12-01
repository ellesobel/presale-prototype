/**
 * The seat map, drawn the way Ticketmaster draws it.
 *
 * Zoomed out: the bowl. Sections meet edge to edge with seams; on-sale sections
 * are blue in three shades (darker costs more), everything that can't seat the
 * requested group is grey. Hover a section for its price.
 *
 * Click a section and the same map zooms into it — no separate screen — and
 * every seat is drawn in place along its row, with the neighbouring sections
 * still visible around it, as on the real map. A mini-map in the corner keeps
 * the participant oriented. Seat states:
 *   blue          available
 *   blue stripes  in someone else's cart, not bought yet — may come back
 *   grey          sold
 *   navy ring     your pick (not protected yet)
 *   navy          held for you in your cart
 *
 * The map is never filtered by preferences. It always shows every seat.
 */

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ALMOST_GONE_SEATS, RATING_COLORS } from "./RatingChip";
import {
  ARENA,
  MIX_BOXES,
  STAGE,
  allSections,
  sectionById,
  sectionSummary,
  seatLayout,
  seatsForSection,
  type Seat,
  type Section,
} from "../../lib/seatMapModel";

interface ArenaMapProps {
  /** Sections without this many adjacent seats are greyed. */
  quantity: number;
  /** The section zoomed into, or null for the whole bowl. */
  focusId: string | null;
  /**
   * `via` says what moved the view: "section" for a click on a section itself,
   * "seat" for picking a seat in a neighbouring section. Zooming out passes
   * null with no reason.
   */
  onFocus: (sectionId: string | null, via?: "section" | "seat") => void;
  pickIds: Set<string>;
  heldIds: Set<string>;
  /** A seat was clicked: the shop picks the block of seats around it. */
  onSeatClick: (seat: Seat) => void;
  /**
   * View only, for watching the sale from the queue: sections still zoom and
   * every seat still shows its live state, but nothing can be picked. The
   * mouse wheel scrolls the page rather than zooming (pinch, ctrl + wheel and
   * the +/- buttons still zoom), since the map sits in a scrolling page.
   */
  readOnly?: boolean;
  /**
   * A listing hovered in the sidebar: its section is shaded on the bowl, or,
   * once the map shows seats, a ring marks the seats themselves.
   */
  hoverSectionId?: string | null;
  hoverIds?: Set<string>;
}

const NO_IDS = new Set<string>();

const SEAT_BLUE = "#2456e0";
const SEAT_GONE = "#c9c9c9";
const SEAT_MINE = "#1f262d";
/** At or above this zoom the map switches from sections to seats. */
const SEAT_ZOOM = 2.4;
const MAX_ZOOM = 7;

type Hover =
  | { kind: "section"; section: Section; clientX: number; clientY: number }
  | { kind: "seat"; seat: Seat; clientX: number; clientY: number };

export default function ArenaMap({
  quantity,
  focusId,
  onFocus,
  pickIds,
  heldIds,
  onSeatClick,
  readOnly = false,
  hoverSectionId = null,
  hoverIds = NO_IDS,
}: ArenaMapProps) {
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  /*
   * The view. Three copies of "where the map is looking":
   *   goal    – where it is heading (wheel, pinch, buttons, drag write here);
   *   display – what is on screen right now, eased toward the goal each frame
   *             and written straight onto the <svg> viewBox;
   *   view    – React state, committed once the motion settles.
   * Only `view` re-renders the few thousand seat circles, so a gesture costs
   * one attribute write per frame and a single render when it stops. Before,
   * every wheel notch and drag step re-rendered the whole map, which is what
   * made zooming stutter and jump.
   */
  const HOME = { zoom: 1, x: ARENA.cx as number, y: ARENA.cy as number };
  type View = typeof HOME;
  const [view, setView] = useState<View>(HOME);
  const zoom = view.zoom;
  const center = view;
  const [hover, setHoverState] = useState<Hover | null>(null);
  // No tooltips while the map is being dragged or pinched: each one re-renders
  // the whole map, and crossing seats mid-drag set them dozens of times a
  // second. Clearing (null, or a function that clears) still goes through.
  const setHover: typeof setHoverState = (h) => {
    if (h && typeof h !== "function" && (drag.current?.moved || holding.current)) return;
    setHoverState(h);
  };
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const miniRef = useRef<SVGRectElement>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null);
  // Focus changes made by clicking a seat should not re-centre the view.
  const selfFocus = useRef(false);
  const stripe = useId().replace(/:/g, "");

  const goal = useRef<View>(HOME);
  const display = useRef<View>(HOME);
  // A "fly" (to a section, or home) is a fixed-length tween, so seats arrive on
  // time; everything else glides with exponential smoothing, which handles a
  // stream of wheel events without restarting an animation on each one.
  const tween = useRef<{ from: View; start: number; duration: number } | null>(null);
  const smooth = useRef(80);
  const frame = useRef(0);
  const lastT = useRef(0);
  const holding = useRef(false);
  // True only during a fly: seats are hidden for it and fade in on arrival.
  const [animating, setAnimating] = useState(false);

  function boxFor(z: number, cx: number, cy: number) {
    const w = ARENA.width / z;
    const h = ARENA.height / z;
    return {
      w,
      h,
      x: Math.max(0, Math.min(ARENA.width - w, cx - w / 2)),
      y: Math.max(0, Math.min(ARENA.height - h, cy - h / 2)),
    };
  }

  /** Keeps the centre where the box can actually go, so drags never hit a dead zone at the edge. */
  const clampView = (v: View): View => {
    const z = Math.max(1, Math.min(MAX_ZOOM, v.zoom));
    const b = boxFor(z, v.x, v.y);
    return { zoom: z, x: b.x + b.w / 2, y: b.y + b.h / 2 };
  };

  const reduceMotion = () =>
    typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  const paint = () => {
    const d = display.current;
    const b = boxFor(d.zoom, d.x, d.y);
    svgRef.current?.setAttribute("viewBox", `${b.x} ${b.y} ${b.w} ${b.h}`);
    const m = miniRef.current;
    if (m) {
      m.setAttribute("x", String(b.x));
      m.setAttribute("y", String(b.y));
      m.setAttribute("width", String(b.w));
      m.setAttribute("height", String(b.h));
    }
  };

  const commitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Commit once a stream of instant moves (trackpad pinch) pauses, not on every event. */
  const commitSoon = () => {
    if (commitTimer.current) clearTimeout(commitTimer.current);
    commitTimer.current = setTimeout(() => {
      commitTimer.current = null;
      if (!holding.current && !frame.current) commit();
    }, 160);
  };

  const commit = () => {
    const g = goal.current;
    setView((v) => (v.zoom === g.zoom && v.x === g.x && v.y === g.y ? v : { ...g }));
    setAnimating(false);
  };

  const step = (t: number) => {
    const g = goal.current;
    const d = display.current;
    let done: boolean;
    if (tween.current) {
      const { from, start, duration } = tween.current;
      const p = Math.min(1, Math.max(0, (t - start) / duration));
      const e = 1 - Math.pow(1 - p, 3);
      display.current = {
        zoom: from.zoom * Math.pow(g.zoom / from.zoom, e),
        x: from.x + (g.x - from.x) * e,
        y: from.y + (g.y - from.y) * e,
      };
      done = p >= 1;
    } else {
      const dt = Math.min(64, Math.max(0, t - lastT.current));
      const k = 1 - Math.exp(-dt / smooth.current);
      const lz = Math.log(d.zoom);
      const next = {
        zoom: Math.exp(lz + (Math.log(g.zoom) - lz) * k),
        x: d.x + (g.x - d.x) * k,
        y: d.y + (g.y - d.y) * k,
      };
      // Settled once the rest of the move is under about a third of a pixel.
      const px = (ARENA.width / g.zoom) / 900;
      done =
        Math.abs(Math.log(next.zoom / g.zoom)) < 0.0015 &&
        Math.abs(next.x - g.x) < px &&
        Math.abs(next.y - g.y) < px;
      display.current = done ? { ...g } : next;
    }
    lastT.current = t;
    if (done) display.current = { ...g };
    paint();
    if (!done) {
      frame.current = requestAnimationFrame(step);
      return;
    }
    frame.current = 0;
    tween.current = null;
    if (!holding.current) commit();
  };

  const run = () => {
    if (frame.current) return;
    lastT.current = performance.now();
    frame.current = requestAnimationFrame(step);
  };

  /**
   * Move the view. "fly" tweens there with seats hidden (section clicks, reset);
   * "glide" eases there and can be retargeted every event (wheel, buttons);
   * "jump" puts it there now (drag, touch pinch), so the map stays under the
   * fingers.
   */
  const moveTo = (v: View, how: "fly" | "glide" | "jump", ease = 80) => {
    goal.current = clampView(v);
    if (how === "jump" || reduceMotion()) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      tween.current = null;
      display.current = { ...goal.current };
      paint();
      if (!holding.current) commitSoon();
      return;
    }
    if (how === "fly") {
      tween.current = { from: { ...display.current }, start: performance.now(), duration: 360 };
      setAnimating(true);
      // Commit the destination now so its seats are chosen (and ready) for the
      // moment the fly lands; they stay hidden while `animating`.
      setView({ ...goal.current });
    } else {
      tween.current = null;
      smooth.current = ease;
    }
    run();
  };

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      if (commitTimer.current) clearTimeout(commitTimer.current);
    },
    []
  );

  // Follow the focused section: a listing click or a section click zooms there;
  // clearing it returns to the whole bowl. A layout effect, so the zoom starts
  // on the very next frame, not after a paint.
  useLayoutEffect(() => {
    if (selfFocus.current) {
      selfFocus.current = false;
      return;
    }
    const s = focusId ? sectionById(focusId) : undefined;
    if (s) {
      // Close enough that seats are easy targets, as on the real zoomed map.
      moveTo({ zoom: Math.max(goal.current.zoom, s.tier === "floor" ? 6.5 : 5.2), x: s.label.x, y: s.label.y }, "fly");
    } else if (goal.current.zoom !== 1) {
      moveTo(HOME, "fly");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId]);

  // On screen now, and where it is heading. Seats are chosen from the
  // committed view, which during a fly is already the destination.
  const shown = boxFor(display.current.zoom, display.current.x, display.current.y);
  const target = boxFor(zoom, center.x, center.y);
  const { w: vw, h: vh, x: vx, y: vy } = shown;
  const seatMode = zoom >= SEAT_ZOOM && !animating;

  /*
   * Pinch and wheel zoom, around the pointer. Trackpad pinches arrive as wheel
   * events with ctrlKey set; a mouse wheel zooms too. Each event moves the
   * goal (not the screen), so quick notches add up and the view glides after
   * them instead of stepping.
   */
  const live = useRef({ focusId });
  live.current = { focusId };

  const zoomAround = (factor: number, clientX: number, clientY: number, how: "glide" | "jump", ease = 80) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const g = goal.current;
    const next = Math.max(1, Math.min(MAX_ZOOM, g.zoom * factor));
    if (next === g.zoom) return;
    const cur = boxFor(g.zoom, g.x, g.y);
    const fx = (clientX - rect.left) / rect.width;
    const fy = (clientY - rect.top) / rect.height;
    // Keep the point under the pointer fixed while the scale changes.
    const wx = cur.x + fx * cur.w;
    const wy = cur.y + fy * cur.h;
    const nw = ARENA.width / next;
    const nh = ARENA.height / next;
    moveTo({ zoom: next, x: wx - fx * nw + nw / 2, y: wy - fy * nh + nh / 2 }, how, ease);
    // Pinching back out past seat level leaves the section, without snapping
    // the view to the whole bowl the way the reset button does.
    if (next < SEAT_ZOOM && live.current.focusId) {
      selfFocus.current = true;
      onFocus(null);
    }
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      if (readOnlyRef.current && !e.ctrlKey) return;
      e.preventDefault();
      // Lines or pages (some mice) become pixels, and one event's effect is
      // capped, so a hard flick can't leap from the bowl to a single seat.
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dy = Math.max(-120, Math.min(120, e.deltaY * unit));
      // Pinch deltas are small and fine-grained; wheel notches are large.
      // A trackpad pinch is already a smooth stream, so it applies directly
      // (easing it made the map lag and drift from under the fingers); mouse
      // wheel notches are coarse steps, so those glide.
      if (e.ctrlKey) zoomAround(Math.exp(-dy * 0.01), e.clientX, e.clientY, "jump");
      else zoomAround(Math.exp(-dy * 0.0022), e.clientX, e.clientY, "glide", 90);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
    // zoomAround reads everything through refs, so binding once is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinchDist = useRef<number | null>(null);

  const zoomBy = (factor: number) => {
    const g = goal.current;
    const next = Math.max(1, Math.min(MAX_ZOOM, g.zoom * factor));
    if (next < SEAT_ZOOM && focusId) {
      selfFocus.current = true;
      onFocus(null);
    }
    moveTo({ ...g, zoom: next }, "glide", 110);
  };

  const reset = () => {
    onFocus(null);
    moveTo(HOME, "fly");
  };

  const endHold = () => {
    if (!holding.current) return;
    holding.current = false;
    if (!frame.current) commit();
  };

  /** The block a seat click would take: it plus adjacent free seats. */
  const local = (clientX: number, clientY: number) => {
    const r = wrapRef.current?.getBoundingClientRect();
    return r ? { left: clientX - r.left, top: clientY - r.top } : { left: 0, top: 0 };
  };

  // Only sections near the viewport get seats drawn, so a zoomed map renders a
  // few thousand circles rather than all fifteen thousand.
  const margin = Math.max(70, target.w * 0.6);
  const nearView = (s: Section) =>
    s.label.x > target.x - margin &&
    s.label.x < target.x + target.w + margin &&
    s.label.y > target.y - margin &&
    s.label.y < target.y + target.h + margin;

  return (
    <div className="amap" ref={wrapRef}>
      <svg
        ref={svgRef}
        className={`amap__svg ${zoom > 1 ? "is-zoomed" : ""}`}
        viewBox={`${vx} ${vy} ${vw} ${vh}`}
        role="group"
        aria-label={seatMode ? "Seat map, zoomed in" : "Arena seat map"}
        onPointerDown={(e) => {
          if (e.pointerType === "touch") {
            touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (touches.current.size === 2) {
              const [a, b] = [...touches.current.values()];
              pinchDist.current = Math.hypot(a.x - b.x, a.y - b.y);
              drag.current = null;
              holding.current = true;
              return;
            }
          }
          if (goal.current.zoom === 1) return;
          // Start from what is on screen, so grabbing a gliding map doesn't jump.
          goal.current = { ...display.current };
          drag.current = { x: e.clientX, y: e.clientY, cx: display.current.x, cy: display.current.y, moved: false };
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "touch" && touches.current.has(e.pointerId)) {
            touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (touches.current.size === 2 && pinchDist.current) {
              const [a, b] = [...touches.current.values()];
              const dist = Math.hypot(a.x - b.x, a.y - b.y);
              zoomAround(dist / pinchDist.current, (a.x + b.x) / 2, (a.y + b.y) / 2, "jump");
              pinchDist.current = dist;
              return;
            }
          }
          const d = drag.current;
          if (!d) return;
          const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const k = ARENA.width / goal.current.zoom / rect.width;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (!d.moved && Math.abs(dx) + Math.abs(dy) > 4) {
            d.moved = true;
            holding.current = true;
            // Keep the drag even if the pointer leaves the map or crosses a
            // tooltip. Only once it moves, so plain clicks still reach seats.
            try {
              (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
            } catch {
              /* pointer already gone */
            }
            (e.currentTarget as SVGSVGElement).classList.add("is-dragging");
            // Tooltips would trail behind a moving map.
            setHover(null);
          }
          if (d.moved) moveTo({ zoom: goal.current.zoom, x: d.cx - dx * k, y: d.cy - dy * k }, "jump");
        }}
        onPointerUp={(e) => {
          touches.current.delete(e.pointerId);
          if (touches.current.size < 2) pinchDist.current = null;
          (e.currentTarget as SVGSVGElement).classList.remove("is-dragging");
          // Cleared after this event, so the click that follows a drag sees it.
          setTimeout(() => (drag.current = null), 0);
          if (touches.current.size === 0) endHold();
        }}
        onPointerCancel={(e) => {
          (e.currentTarget as SVGSVGElement).classList.remove("is-dragging");
          touches.current.delete(e.pointerId);
          pinchDist.current = null;
          drag.current = null;
          endHold();
        }}
        onPointerLeave={(e) => {
          // A captured drag carries on outside the map; only a plain hover ends here.
          if (drag.current?.moved) return;
          (e.currentTarget as SVGSVGElement).classList.remove("is-dragging");
          drag.current = null;
          if (touches.current.size === 0) endHold();
        }}
      >
        <defs>
          <pattern id={stripe} width="1.4" height="1.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="1.4" height="1.4" fill="#ffffff" />
            <rect width="0.7" height="1.4" fill={SEAT_BLUE} />
          </pattern>
        </defs>

        <path d={STAGE.path} className="amap__stage" />
        <rect
          x={STAGE.porch.x + 1}
          y={STAGE.porch.y + 1}
          width={STAGE.porch.w - 2}
          height={STAGE.porch.h - 2}
          className="amap__porch"
        />
        <text
          className="amap__stage-label"
          textAnchor="middle"
          transform={`translate(${STAGE.box.x + STAGE.box.w / 2 + 6} ${STAGE.box.y + STAGE.box.h / 2}) rotate(-90)`}
        >
          STAGE
        </text>
        <text className="amap__porch-label" textAnchor="middle" x={STAGE.porch.x + STAGE.porch.w / 2} y={STAGE.porch.y + 22}>
          <tspan x={STAGE.porch.x + STAGE.porch.w / 2}>FRONT</tspan>
          <tspan x={STAGE.porch.x + STAGE.porch.w / 2} dy="8">PORCH</tspan>
        </text>
        {MIX_BOXES.map((m, i) => (
          <g key={`mix-${i}`}>
            <rect x={m.x} y={m.y} width={m.w} height={m.h} className="amap__mix" />
            <text className="amap__mix-label" textAnchor="middle" x={m.x + m.w / 2} y={m.y + m.h / 2 + 2.5}>
              MIX
            </text>
          </g>
        ))}

        {allSections().map((section) => {
          const summary = sectionSummary(section.id);
          // Usable with any seat left: a click fills the rest of the group
          // from the nearest seats, in the next section over if need be.
          const usable = !section.offSale && (summary?.availableCount ?? 0) > 0;
          const active = focusId === section.id;
          const pointed = !seatMode && hoverSectionId === section.id;

          // In seat view the sections become pale outlines so the seats carry
          // the colour, as on the real map.
          // Coloured by seat rating, matching the listings' rating badges. A
          // section almost sold out is a pale tint of its colour, labelled in
          // the full colour: the same rating, fading.
          const color = RATING_COLORS[section.rating];
          const faded = usable && !active && !pointed && !seatMode && (summary?.availableCount ?? 0) <= ALMOST_GONE_SEATS;
          const fill = seatMode ? "#ffffff" : active || pointed ? "#1f262d" : faded ? `${color}33` : usable ? color : "#a8a8a8";

          return (
            <g
              key={section.id}
              className={`amap__section ${usable ? "is-open" : "is-closed"} ${seatMode ? "is-seatmode" : ""} ${pointed ? "is-pointed" : ""}`}
              onMouseEnter={(e) => !seatMode && setHover({ kind: "section", section, clientX: e.clientX, clientY: e.clientY })}
              onMouseMove={(e) => !seatMode && setHover({ kind: "section", section, clientX: e.clientX, clientY: e.clientY })}
              onMouseLeave={() => setHover((h) => (h?.kind === "section" ? null : h))}
              onClick={() => {
                if (drag.current?.moved || seatMode) return;
                if (usable) onFocus(section.id, "section");
              }}
              role={seatMode ? undefined : "button"}
              tabIndex={!seatMode && usable ? 0 : -1}
              aria-label={
                seatMode
                  ? undefined
                  : usable
                    ? `Section ${section.id}, from $${summary?.fromPrice}`
                    : `Section ${section.id}, sold out`
              }
              onKeyDown={(e) => {
                if (!seatMode && usable && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  onFocus(section.id, "section");
                }
              }}
            >
              <path d={section.path} fill={fill} className="amap__box" />
              {!seatMode && (
                <text
                  x={section.label.x}
                  y={section.label.y}
                  textAnchor="middle"
                  className={`amap__label ${section.id.length > 3 ? "is-long" : ""}`}
                  style={faded ? { fill: color } : undefined}
                >
                  {/* "GA RIGHT" and "GA LEFT" stack onto two lines to fit their boxes. */}
                  {section.id.includes(" ")
                    ? section.id.split(" ").map((word, i) => (
                        <tspan key={word} x={section.label.x} dy={i === 0 ? -4 : 9}>
                          {word}
                        </tspan>
                      ))
                    : section.id}
                </text>
              )}
            </g>
          );
        })}

        {seatMode &&
          allSections()
            .filter(nearView)
            .map((section) => {
              const { points, r } = seatLayout(section.id);
              return (
                <g key={`seats-${section.id}`} className="seats">
                  {hoverIds.size > 0 &&
                    seatsForSection(section.id).map((seat, i) => {
                      const p = points[i];
                      if (!p || !hoverIds.has(seat.id)) return null;
                      return <circle key={`halo-${seat.id}`} cx={p.x} cy={p.y} r={r * 1.9} className="seat__halo" />;
                    })}
                  {seatsForSection(section.id).map((seat, i) => {
                    const p = points[i];
                    if (!p) return null;
                    const held = heldIds.has(seat.id);
                    const picked = pickIds.has(seat.id);
                    const selectable = seat.status === "available" && !readOnly;
                    const fill = held
                      ? SEAT_MINE
                      : picked
                        ? SEAT_BLUE
                        : seat.status === "sold"
                          ? SEAT_GONE
                          : seat.status === "held"
                            ? `url(#${stripe})`
                            : SEAT_BLUE;
                    return (
                      <circle
                        key={seat.id}
                        cx={p.x}
                        cy={p.y}
                        r={r}
                        fill={fill}
                        stroke={picked ? SEAT_MINE : seat.status === "held" && !held ? SEAT_BLUE : "none"}
                        strokeWidth={picked ? r * 0.55 : r * 0.18}
                        className={`seat ${selectable ? "is-open" : ""}`}
                        onMouseEnter={(e) => setHover({ kind: "seat", seat, clientX: e.clientX, clientY: e.clientY })}
                        onMouseLeave={() => setHover((h) => (h?.kind === "seat" && h.seat.id === seat.id ? null : h))}
                        onClick={() => {
                          if (drag.current?.moved || readOnly) return;
                          // The shop picks the block of seats around this one.
                          if (seat.status !== "available") return;
                          if (seat.sectionId !== focusId) {
                            selfFocus.current = true;
                            onFocus(seat.sectionId, "seat");
                          }
                          onSeatClick(seat);
                        }}
                        aria-label={`Section ${seat.sectionId} row ${seat.row} seat ${seat.number}, ${
                          seat.status === "available" ? `$${seat.price}` : seat.status === "held" ? "in someone's cart" : "sold"
                        }`}
                      />
                    );
                  })}
                </g>
              );
            })}
      </svg>

      {/* Mini-map, as in the corner of the real zoomed map. Click to jump. */}
      {zoom > 1 && (
        <svg
          className="minimap"
          viewBox={`0 0 ${ARENA.width} ${ARENA.height}`}
          aria-label="Overview — click to move the view"
          onClick={(e) => {
            const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
            moveTo(
              {
                zoom: goal.current.zoom,
                x: ((e.clientX - r.left) / r.width) * ARENA.width,
                y: ((e.clientY - r.top) / r.height) * ARENA.height,
              },
              "glide",
              110
            );
          }}
        >
          <rect width={ARENA.width} height={ARENA.height} fill="#5f6368" />
          {allSections().map((s) => (
            <path
              key={s.id}
              d={s.path}
              fill={!s.offSale && (sectionSummary(s.id)?.availableCount ?? 0) > 0 ? RATING_COLORS[s.rating] : "#9a9a9a"}
            />
          ))}
          <path d={STAGE.path} fill="#111" />
          <rect ref={miniRef} x={vx} y={vy} width={vw} height={vh} fill="none" stroke="#ffffff" strokeWidth="10" />
        </svg>
      )}

      <div className="zoom" role="group" aria-label="Map zoom">
        <button type="button" className="zoom__btn" onClick={reset} aria-label="Reset map view">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
            <path d="M16 10a6 6 0 1 1-1.8-4.3M16 3.5v3.2h-3.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button type="button" className="zoom__btn" onClick={() => zoomBy(1.5)} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
            <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
        <button type="button" className="zoom__btn" onClick={() => zoomBy(1 / 1.5)} disabled={zoom <= 1} aria-label="Zoom out">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
            <path d="M4 10h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {hover &&
        (() => {
          const pos = local(hover.clientX, hover.clientY);
          if (hover.kind === "seat") {
            const s = hover.seat;
            return (
              <div className="amap__tip" style={pos} role="status">
                <strong className="amap__tip-title">
                  Sec {s.sectionId} • Row {s.row} • Seat {s.number}
                </strong>
                {heldIds.has(s.id) ? (
                  <span className="amap__tip-meta">Held for you</span>
                ) : s.status === "available" ? (
                  <span className="amap__tip-price">${s.price} each, incl. fees &amp; tax</span>
                ) : s.status === "held" ? (
                  <span className="amap__tip-meta">In someone&apos;s cart — may come back</span>
                ) : (
                  <span className="amap__tip-meta">Sold</span>
                )}
              </div>
            );
          }
          const live = sectionSummary(hover.section.id);
          const available = live?.availableCount ?? 0;
          const together = (live?.bestRun ?? 0) >= quantity;
          return (
            <div className="amap__tip" style={pos} role="status">
              <strong className="amap__tip-title">Sec {hover.section.id}</strong>
              {hover.section.offSale ? (
                <span className="amap__tip-meta">Not on sale for this show</span>
              ) : available === 0 ? (
                <span className="amap__tip-meta">Sold out</span>
              ) : (
                <>
                  <span className="amap__tip-price">From ${live?.fromPrice}</span>
                  <span className="amap__tip-meta">
                    {available} {available === 1 ? "seat" : "seats"} available
                    {!together && quantity > 1 ? " · not all together" : ""}
                  </span>
                </>
              )}
            </div>
          );
        })()}
    </div>
  );
}
