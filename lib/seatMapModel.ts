/**
 * The arena, its seats, and the listings derived from them.
 *
 * One source of truth: a seeded arena is generated once, every seat gets a
 * status and a price, and the sidebar listings are *derived from the seats*
 * rather than invented separately. So a listing that says "Row F, 4 together"
 * corresponds to four actual adjacent circles on the map, and selling one
 * changes both views at once. That correspondence is the thing that makes the
 * map worth looking at.
 *
 * Seat statuses:
 *   available — on sale now
 *   held      — in someone else's cart, not bought yet. Drawn striped. This is
 *               the addition to the usual model: the conventional map makes a
 *               seat vanish the instant someone starts checking out, so the
 *               user's mental picture is wrong and they cannot tell a seat that
 *               is gone from one that might come back.
 *   sold      — gone
 *
 * Pure and free of React, so it can be tested on its own.
 */

import { ticketing } from "../config/prototypeConfig";
import { getSettings } from "./harness";
import { clamp, hashString, makeRng } from "./rng";

export type SeatStatus = "available" | "held" | "sold";
export type Rating = 1 | 2 | 3 | 4 | 5;
export type Tier = "floor" | "lower" | "mid" | "upper";

export interface Section {
  id: string;
  tier: Tier;
  rating: Rating;
  /** All-in price per ticket for a mid-section seat. */
  price: number;
  /** 0 cheapest third, 1 middle, 2 priciest — drives the map's blue shade. */
  priceBand: 0 | 1 | 2;
  /** Not sold for this show (behind the stage); drawn grey, never on sale. */
  offSale: boolean;
  rows: number;
  seatsPerRow: number;
  /** SVG path of the section's outline on the overview map. */
  path: string;
  /** The outline as numbers, so seats can be laid out inside it. */
  shape: SectionShape;
  /** Where its number is drawn. */
  label: { x: number; y: number };
}

export type SectionShape =
  | { kind: "rect"; x: number; y: number; w: number; h: number }
  | {
      kind: "wedge";
      a0: number;
      a1: number;
      inner: readonly [number, number];
      outer: readonly [number, number];
      /** Squareness of the ring's outline (2 is an ellipse). */
      n: number;
    };

export interface Seat {
  id: string;
  sectionId: string;
  /** Row letter, A nearest the stage. */
  row: string;
  /** 1-based seat number within the row. */
  number: number;
  rowIndex: number;
  status: SeatStatus;
  price: number;
  /** Wheelchair space. Sits at the ends of an accessible back row. */
  ada: boolean;
  /** Ticket type id, from config ticketing.ticketTypes. */
  ticketType: string;
}

export interface Listing {
  id: string;
  sectionId: string;
  row: string;
  rating: Rating;
  tier: Tier;
  /** All-in price per ticket. */
  price: number;
  /** How many adjacent seats are free in this run. */
  available: number;
  /** Includes a wheelchair space; the other seats are companion seats. */
  ada: boolean;
  /** Ticket type id. A listing never mixes types. */
  ticketType: string;
  /** The seats that would be taken, for the requested quantity. */
  seats: Seat[];
}

/* ------------------------------------------------------------------ *
 * Stadium geometry
 * ------------------------------------------------------------------ */

/*
 * MetLife Stadium in its end-stage concert layout, redrawn from the venue's
 * seating chart: the stage at the west end with the Front Porch and a runway
 * out into the field, GA standing either side of the porch, numbered floor
 * sections 1–16 behind it with two sound-mix positions, and the three bowl
 * levels — 100s, 200s (two deep at each end: the A and B sections), 300s —
 * numbered clockwise from the west end, as on the venue map.
 *
 * The bowl is a set of rounded rectangles (superellipses) rather than ovals,
 * so the long sides run straight like a football stadium's. Sections are laid
 * out along each ring by arc length, so a section on a long side is no wider
 * than one at an end.
 *
 * Floor positions were measured off the venue chart (`chart` coordinates
 * below) and scaled onto this canvas.
 */

/** Ring outlines: half-widths [rx, ry] and squareness `n` (2 is an ellipse). */
interface RingSpec {
  inner: readonly [number, number];
  outer: readonly [number, number];
  n: number;
}

export const ARENA = {
  width: 860,
  height: 610,
  cx: 430,
  cy: 305,
  rings: {
    lower: { inner: [165, 97], outer: [243, 156], n: 4 },
    mid: { inner: [250, 190], outer: [347, 222], n: 3.2 },
    upper: { inner: [354, 242], outer: [400, 288], n: 2.8 },
  } satisfies Record<string, RingSpec>,
} as const;

/**
 * Floor positions on the venue chart -> canvas. The chart's floor (stage to
 * sections 13–16) is centred on x 326.5 and is stretched a little sideways so
 * it fills the field from the stage to the 100s, as on the chart.
 */
const CHART_X = 1.5;
const CHART_Y = 1.3;
function chart(x: number, y: number, w: number, h: number) {
  return {
    x: ARENA.cx + (x - 326.5) * CHART_X,
    y: ARENA.cy + (y - 305) * CHART_Y,
    w: w * CHART_X,
    h: h * CHART_Y,
  };
}

function rectPath(x: number, y: number, w: number, h: number): string {
  return `M${x.toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}Z`;
}

const STAGE_BOX = chart(228, 258, 40, 94);
const PORCH_BOX = chart(268, 285, 37, 43);
const RUNWAY_BOX = chart(305, 302, 62, 6);

/** Everything that is stage: drawn dark, never on sale. */
export const STAGE = {
  box: STAGE_BOX,
  porch: PORCH_BOX,
  /** Stage, porch and runway (with its arrowhead tip) as one outline. */
  path: [
    rectPath(STAGE_BOX.x, STAGE_BOX.y, STAGE_BOX.w, STAGE_BOX.h),
    rectPath(PORCH_BOX.x, PORCH_BOX.y, PORCH_BOX.w, PORCH_BOX.h),
    rectPath(RUNWAY_BOX.x, RUNWAY_BOX.y, RUNWAY_BOX.w, RUNWAY_BOX.h),
    `M${(RUNWAY_BOX.x + RUNWAY_BOX.w - 2).toFixed(1)} ${(RUNWAY_BOX.y - 7).toFixed(1)}l12 ${(RUNWAY_BOX.h / 2 + 7).toFixed(1)}l-12 ${(RUNWAY_BOX.h / 2 + 7).toFixed(1)}Z`,
  ].join(""),
};

/** Sound-mix positions on the floor: drawn, labelled, never on sale. */
export const MIX_BOXES = [chart(365, 257, 18, 12), chart(365, 340, 18, 12)];

/** Sections whose centre is within this many degrees of due west (behind the stage) are off sale. */
const BEHIND_STAGE_DEG = 25;
/** The stage is at the west end: 270 degrees clockwise from the top. */
const STAGE_BEARING = 270;

const ROW_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Share of wheelchair spaces still open when the participant reaches the front. */
const ADA_OPEN_SHARE = 0.6;

/** Distance between neighbouring seats, in canvas units, everywhere on the map. */
const SEAT_SPACING = 3.6;

/**
 * Point on a superellipse at compass bearing `deg` (clockwise from the top).
 * `n` = 2 is an ellipse; higher is squarer.
 *
 * Polar rather than the usual parametric form: the parametric form races
 * around the flat ends of a squarish curve, which bunches seats unevenly. In
 * polar form the inner and outer edge of a ring at one bearing lie on the same
 * line from the centre, so wedge sides are straight and seats space evenly.
 */
function onEllipse(rx: number, ry: number, deg: number, n = 2): [number, number] {
  const t = (deg * Math.PI) / 180;
  const s = Math.sin(t);
  const c = Math.cos(t);
  const r = 1 / (Math.abs(s / rx) ** n + Math.abs(c / ry) ** n) ** (1 / n);
  return [ARENA.cx + r * s, ARENA.cy - r * c];
}

/** Outline of a ring wedge between two parameters. */
function wedgePath(
  inner: readonly [number, number],
  outer: readonly [number, number],
  a0: number,
  a1: number,
  n: number
): string {
  const pts: [number, number][] = [];
  const steps = Math.max(2, Math.ceil((a1 - a0) / 1.5));
  for (let i = 0; i <= steps; i++) pts.push(onEllipse(outer[0], outer[1], a0 + ((a1 - a0) * i) / steps, n));
  for (let i = steps; i >= 0; i--) pts.push(onEllipse(inner[0], inner[1], a0 + ((a1 - a0) * i) / steps, n));
  return "M" + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L") + "Z";
}

/** Compass bearing of a canvas point from the centre, clockwise from the top. */
function bearingOf(x: number, y: number): number {
  const deg = (Math.atan2(x - ARENA.cx, -(y - ARENA.cy)) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/** Degrees between a bearing and the stage, 0 to 180. */
function fromStage(bearing: number): number {
  return Math.abs(((bearing - STAGE_BEARING + 540) % 360) - 180);
}

/** 0 directly behind the stage, 1 straight across from it. */
function facingQuality(bearing: number): number {
  return clamp(fromStage(bearing) / 180, 0, 1);
}

function ratingFromQuality(q: number, tier: Tier): Rating {
  const lift = tier === "floor" ? 1.6 : tier === "lower" ? 0.9 : tier === "mid" ? 0.6 : 0;
  const score = q * 4 + lift;
  if (score >= 4.4) return 5;
  if (score >= 3.4) return 4;
  if (score >= 2.4) return 3;
  if (score >= 1.4) return 2;
  return 1;
}

/*
 * Section numbers in clockwise order, starting with the one centred on the
 * west end behind the stage. A weight other than 1 widens or narrows a
 * section: the big corner wedges, and the narrow lettered sections.
 */
type RingEntry = string | [string, number];

const LOWER: RingEntry[] = [
  "101", "103", "104", ["106", 1.5], "108", "109", "110", ["111A", 0.7], ["111C", 0.7], "112", "113",
  "114", ["115C", 0.7], ["115A", 0.7], "116", "117", "118", ["121", 1.5], "123", "124", "126", ["128", 1.18],
  // South side: fewer, wider sections than the north, as on the venue chart,
  // so 126 lands due east opposite 101.
  ["129", 1.18], ["131", 1.77], ["133", 1.18], ["134", 1.18], ["135", 1.18], ["137", 1.18],
  ["139", 1.18], ["140", 1.18], ["142", 1.18], ["143", 1.18], ["144", 1.18], ["146", 1.77],
  ["148", 1.18], ["149", 1.18],
];

const MID: RingEntry[] = [
  "201", "202A", "203A", "204", "205A", "206A", ["207C", 0.6], "208", "209", "210", "211", "212",
  "213", "215", "216", "217", "218", "219", ["220C", 0.6], "221A", "222A", "223", "224A", "225A",
  "226", "227A", "228A", "229", "230A", "231A", ["232C", 0.6], "233", "234", "235", "236", "237",
  "239", "240", "241", "242", "243", "244", ["245C", 0.6], "246A", "247A", "248", "249A", "250A",
];

/** 200s that are two deep at the ends of the bowl: A in front, B behind. */
const MID_BEHIND: Record<string, string> = {
  "202A": "202B",
  "203A": "203B",
  "249A": "249B",
  "250A": "250B",
  "224A": "224B",
  "225A": "225B",
  "227A": "227B",
  "228A": "228B",
};

const UPPER: RingEntry[] = Array.from({ length: 50 }, (_, i) => String(301 + i));

/**
 * Splits a ring into sections of equal arc length (times each one's weight),
 * with the first centred on the west end. Returns [a0, a1] parameters.
 */
function layoutRing(spec: RingSpec, weights: number[]): [number, number][] {
  const rx = (spec.inner[0] + spec.outer[0]) / 2;
  const ry = (spec.inner[1] + spec.outer[1]) / 2;
  const N = 3600;
  const cum = new Float64Array(N + 1);
  let [px, py] = onEllipse(rx, ry, 0, spec.n);
  for (let i = 1; i <= N; i++) {
    const [x, y] = onEllipse(rx, ry, (i * 360) / N, spec.n);
    cum[i] = cum[i - 1] + Math.hypot(x - px, y - py);
    px = x;
    py = y;
  }
  const total = cum[N];
  const paramAt = (len: number): number => {
    const L = ((len % total) + total) % total;
    let lo = 0;
    let hi = N;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < L) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.max(1, lo);
    const f = (L - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    return ((i - 1 + f) * 360) / N;
  };

  const sum = weights.reduce((a, b) => a + b, 0);
  const unit = total / sum;
  // Arc length at due west (parameter 270), minus half the first section.
  let at = cum[Math.round((270 / 360) * N)] - (weights[0] * unit) / 2;
  const out: [number, number][] = [];
  for (const w of weights) {
    const a0 = paramAt(at);
    let a1 = paramAt(at + w * unit);
    if (a1 < a0) a1 += 360; // wraps past the top
    out.push([a0, a1]);
    at += w * unit;
  }
  return out;
}

function buildArena(): Section[] {
  const rng = makeRng(ticketing.seed);
  const sections: Omit<Section, "priceBand">[] = [];

  // Floor, measured off the venue chart. GA standing either side of the Front
  // Porch, then the numbered sections running back from the stage.
  const floor: { id: string; box: ReturnType<typeof chart>; base: number; rating: Rating }[] = [
    { id: "1", box: chart(273, 242, 29, 15), base: 236, rating: 5 },
    { id: "GA RIGHT", box: chart(273, 258, 29, 25), base: 262, rating: 5 },
    { id: "GA LEFT", box: chart(273, 328, 29, 22), base: 262, rating: 5 },
    { id: "2", box: chart(273, 350, 29, 13), base: 236, rating: 5 },
    { id: "3", box: chart(305, 242, 57, 15), base: 214, rating: 5 },
    { id: "4", box: chart(305, 258, 57, 25), base: 222, rating: 5 },
    { id: "5", box: chart(308, 284, 54, 16), base: 222, rating: 5 },
    { id: "6", box: chart(308, 310, 54, 16), base: 222, rating: 5 },
    { id: "7", box: chart(305, 327, 57, 23), base: 222, rating: 5 },
    { id: "8", box: chart(305, 350, 57, 13), base: 214, rating: 5 },
    { id: "9", box: chart(384, 262, 16, 16), base: 176, rating: 4 },
    { id: "10", box: chart(364, 280, 34, 22), base: 188, rating: 4 },
    { id: "11", box: chart(364, 308, 34, 22), base: 188, rating: 4 },
    { id: "12", box: chart(384, 331, 16, 13), base: 176, rating: 4 },
    { id: "13", box: chart(403, 258, 22, 20), base: 168, rating: 4 },
    { id: "14", box: chart(403, 287, 22, 15), base: 172, rating: 4 },
    { id: "15", box: chart(403, 303, 22, 14), base: 172, rating: 4 },
    { id: "16", box: chart(403, 330, 22, 15), base: 168, rating: 4 },
  ];
  for (const f of floor) {
    const { x, y, w, h } = f.box;
    sections.push({
      id: f.id,
      tier: "floor",
      rating: f.rating,
      price: Math.round(f.base * (0.95 + rng() * 0.1)),
      offSale: false,
      rows: Math.max(2, Math.round((w * 0.84) / SEAT_SPACING)),
      seatsPerRow: Math.max(2, Math.round((h * 0.84) / SEAT_SPACING)),
      path: rectPath(x, y, w, h),
      shape: { kind: "rect", x, y, w, h },
      label: { x: x + w / 2, y: y + h / 2 + 3.5 },
    });
  }

  const ring = (
    tier: "lower" | "mid" | "upper",
    entries: RingEntry[],
    priceFloor: number,
    priceSpan: number
  ) => {
    const spec: RingSpec = ARENA.rings[tier];
    const ids = entries.map((e) => (typeof e === "string" ? e : e[0]));
    const weights = entries.map((e) => (typeof e === "string" ? 1 : e[1]));
    const spans = layoutRing(spec, weights);

    const add = (
      id: string,
      a0: number,
      a1: number,
      inner: readonly [number, number],
      outer: readonly [number, number]
    ) => {
      const mid = (a0 + a1) / 2;
      // Rows and seats from the section's real size, so every section is
      // seated at the same density as the floor.
      const [ix, iy] = onEllipse(inner[0], inner[1], mid, spec.n);
      const [ox, oy] = onEllipse(outer[0], outer[1], mid, spec.n);
      const depth = Math.hypot(ox - ix, oy - iy);
      let width = 0;
      for (let k = 0; k < 12; k++) {
        const [x0, y0] = onEllipse((inner[0] + outer[0]) / 2, (inner[1] + outer[1]) / 2, a0 + ((a1 - a0) * k) / 12, spec.n);
        const [x1, y1] = onEllipse((inner[0] + outer[0]) / 2, (inner[1] + outer[1]) / 2, a0 + ((a1 - a0) * (k + 1)) / 12, spec.n);
        width += Math.hypot(x1 - x0, y1 - y0);
      }
      const rowCount = clamp(Math.round((depth * 0.8) / SEAT_SPACING), 2, ROW_LETTERS.length);
      const perRow = Math.max(3, Math.round((width * 0.84) / SEAT_SPACING));
      const [lx, ly] = onEllipse((inner[0] + outer[0]) / 2, (inner[1] + outer[1]) / 2, mid, spec.n);
      const bearing = bearingOf(lx, ly);
      const q = facingQuality(bearing);
      const behind = fromStage(bearing) < BEHIND_STAGE_DEG;
      sections.push({
        id,
        tier,
        rating: behind ? 1 : ratingFromQuality(q, tier),
        price: Math.round((priceFloor + q * priceSpan) * (0.94 + rng() * 0.12)),
        offSale: behind,
        rows: rowCount,
        seatsPerRow: perRow,
        path: wedgePath(inner, outer, a0, a1, spec.n),
        shape: { kind: "wedge", a0, a1, inner, outer, n: spec.n },
        label: { x: lx, y: ly + 3.5 },
      });
    };

    ids.forEach((id, i) => {
      const [a0, a1] = spans[i];
      const behindId = tier === "mid" ? MID_BEHIND[id] : undefined;
      if (behindId) {
        // Two deep: split the ring's depth between the A and B sections.
        const split: [number, number] = [
          (spec.inner[0] + spec.outer[0]) / 2,
          (spec.inner[1] + spec.outer[1]) / 2,
        ];
        add(id, a0, a1, spec.inner, split);
        add(behindId, a0, a1, split, spec.outer);
      } else {
        add(id, a0, a1, spec.inner, spec.outer);
      }
    });
  };

  ring("lower", LOWER, 92, 86);
  ring("mid", MID, 118, 64);
  ring("upper", UPPER, 44, 58);

  // Price bands for the map's blue shades: cheapest, middle and priciest third
  // of what is actually on sale.
  const prices = sections.filter((s) => !s.offSale).map((s) => s.price).sort((a, b) => a - b);
  const cut1 = prices[Math.floor(prices.length / 3)];
  const cut2 = prices[Math.floor((prices.length * 2) / 3)];

  return sections.map((s) => ({
    ...s,
    priceBand: s.price >= cut2 ? 2 : s.price >= cut1 ? 1 : 0,
  }));
}

/* ------------------------------------------------------------------ *
 * Seats
 * ------------------------------------------------------------------ */

/**
 * Which ticket type a row is sold as. VIP packages sit in the front rows of
 * the pit and of floor section 1; Official Platinum in the front rows of the
 * best floor and 100s sections; everything else is Standard Admission.
 */
export function ticketTypeFor(section: Pick<Section, "id" | "tier" | "rating">, rowIndex: number): string {
  if ((section.id === "GA RIGHT" || section.id === "GA LEFT") && rowIndex < 3) return "vip-pit";
  if ((section.id === "1" || section.id === "2") && rowIndex < 2) return "vip-floor";
  if ((section.id === "4" || section.id === "7") && rowIndex < 2) return "platinum";
  if (section.tier === "lower" && section.rating >= 4 && rowIndex < 2) return "platinum";
  return "standard";
}

/**
 * Seats for one section.
 *
 * Availability is a random walk along each row rather than an independent coin
 * flip per seat, so sold seats come in blocks the way they actually do — which
 * is also what makes "four together" a meaningful thing to look for.
 */
function buildSeats(section: Section, generation: number): Seat[] {
  const rng = makeRng(hashString(section.id) ^ ticketing.seed ^ (generation * 7919));
  const seats: Seat[] = [];

  const soldCut = ticketing.soldShare;
  const heldCut = ticketing.soldShare + ticketing.heldShare;

  // Accessible seating: the back row of every third bowl section and of the
  // rear floor sections, two wheelchair spaces at each end of the row.
  const accessible =
    section.tier === "floor"
      ? section.id === "13" || section.id === "16"
      : parseInt(section.id, 10) % 3 === 0;
  const lastRow = section.rows - 1;

  for (let r = 0; r < section.rows; r++) {
    // Front rows cost more and are emptier, as they sell first.
    const type = ticketTypeFor(section, r);
    const multiple = ticketing.ticketTypes.find((t) => t.id === type)?.multiple ?? 1;
    const rowPrice = Math.round(section.price * (1.2 - r * (0.42 / section.rows)) * multiple);
    let walk = rng();

    for (let s = 0; s < section.seatsPerRow; s++) {
      walk += (rng() - 0.5) * 0.34;
      walk = clamp(walk, 0, 1);

      // Front rows skew sold.
      const pressure = 1 - (r / section.rows) * 0.25;
      const roll = clamp(walk * pressure, 0, 1);

      // Wheelchair spaces sell slowly in real sales — they are meant for the
      // people who need them — so most are still open when seats open here.
      const ada = accessible && r === lastRow && (s < 2 || s >= section.seatsPerRow - 2);
      const status: SeatStatus = section.offSale
        ? "sold"
        : ada
          ? rng() < ADA_OPEN_SHARE
            ? "available"
            : "sold"
          : roll < soldCut
            ? "sold"
            : roll < heldCut
              ? "held"
              : "available";

      seats.push({
        id: `${section.id}-${ROW_LETTERS[r]}-${s + 1}`,
        sectionId: section.id,
        row: ROW_LETTERS[r],
        number: s + 1,
        rowIndex: r,
        status,
        price: rowPrice,
        ada,
        ticketType: type,
      });
    }
  }

  return seats;
}

/* ------------------------------------------------------------------ *
 * Cached arena, rebuilt on reset
 * ------------------------------------------------------------------ */

interface Arena {
  sections: Section[];
  seatsBySection: Map<string, Seat[]>;
}

let cached: Arena | null = null;
let generation = 0;

function arena(): Arena {
  if (!cached) {
    const sections = buildArena();
    const seatsBySection = new Map<string, Seat[]>();
    for (const section of sections) {
      seatsBySection.set(section.id, buildSeats(section, generation));
    }
    cached = { sections, seatsBySection };
  }
  return cached;
}

/** Rebuilds the arena. Called on session reset so every participant starts level. */
let boundsCache: { min: number; max: number } | null = null;

/**
 * The cheapest and dearest seat in the arena, rounded out to the price step —
 * the ends of the price slider. Taken from the initial arena and kept fixed
 * for the session, so the slider doesn't shift under the participant's hand
 * as seats sell.
 */
export function priceBounds(): { min: number; max: number } {
  if (!boundsCache) {
    let min = Infinity;
    let max = 0;
    for (const seats of arena().seatsBySection.values()) {
      for (const s of seats) {
        if (s.price < min) min = s.price;
        if (s.price > max) max = s.price;
      }
    }
    const step = ticketing.priceStep;
    boundsCache = { min: Math.floor(min / step) * step, max: Math.ceil(max / step) * step };
  }
  return boundsCache;
}

/** Seats on sale in every listing that passes `accept` — the panel's ticket count. */
export function ticketsAvailable(quantity: number, accept: (l: Listing) => boolean): number {
  return listingsFor(quantity).filter(accept).reduce((n, l) => n + l.available, 0);
}

export function resetArena(): void {
  boundsCache = null;
  cached = null;
  queueBase = null;
  queueApplied = null;
}

export function allSections(): Section[] {
  return arena().sections;
}

export function sectionById(id: string): Section | undefined {
  return arena().sections.find((s) => s.id === id);
}

export function seatsForSection(id: string): Seat[] {
  return arena().seatsBySection.get(id) ?? [];
}

/** Seats grouped into rows, for drawing a section. */
export function seatRows(id: string): Seat[][] {
  const section = sectionById(id);
  if (!section) return [];
  const seats = seatsForSection(id);
  const rows: Seat[][] = [];
  for (let r = 0; r < section.rows; r++) {
    rows.push(seats.slice(r * section.seatsPerRow, (r + 1) * section.seatsPerRow));
  }
  return rows;
}

/* ------------------------------------------------------------------ *
 * Seat positions, for drawing seats in place on the zoomed map
 * ------------------------------------------------------------------ */

export interface SeatLayout {
  /** One point per seat, in the same order as seatsForSection(). */
  points: { x: number; y: number }[];
  /** Seat radius in map units, sized to the section's spacing. */
  r: number;
}

const layoutCache = new Map<string, SeatLayout>();

/**
 * Where each seat sits inside its section. Bowl seats follow the curve of the
 * wedge — row A along the inner edge nearest the stage, each row a little
 * further out — so rows read as arcs, as on the real map. Floor seats are a
 * grid whose rows run parallel to the stage.
 */
export function seatLayout(id: string): SeatLayout {
  const hit = layoutCache.get(id);
  if (hit) return hit;
  const section = sectionById(id);
  if (!section) return { points: [], r: 0 };

  const { rows, seatsPerRow: n, shape } = section;
  const points: { x: number; y: number }[] = [];
  let r: number;

  if (shape.kind === "rect") {
    const pad = 0.08;
    for (let row = 0; row < rows; row++) {
      for (let s = 0; s < n; s++) {
        points.push({
          // Stage is on the left, so row A is the left-most column.
          x: shape.x + shape.w * (pad + ((1 - 2 * pad) * (row + 0.5)) / rows),
          y: shape.y + shape.h * (pad + ((1 - 2 * pad) * (s + 0.5)) / n),
        });
      }
    }
    const dx = (shape.w * (1 - 2 * pad)) / rows;
    const dy = (shape.h * (1 - 2 * pad)) / n;
    r = Math.min(dx, dy) * 0.36;
  } else {
    const padR = 0.1;
    const padA = 0.08;
    const span = shape.a1 - shape.a0;
    for (let row = 0; row < rows; row++) {
      const t = padR + ((1 - 2 * padR) * (row + 0.5)) / rows;
      const rx = shape.inner[0] + (shape.outer[0] - shape.inner[0]) * t;
      const ry = shape.inner[1] + (shape.outer[1] - shape.inner[1]) * t;
      for (let s = 0; s < n; s++) {
        const a = shape.a0 + span * (padA + ((1 - 2 * padA) * (s + 0.5)) / n);
        const [x, y] = onEllipse(rx, ry, a, shape.n);
        points.push({ x, y });
      }
    }
    // Size seats from the actual spacing in the middle of the section: the
    // stadium's rings are far from circular, so no single radius describes
    // every section.
    const gap = (a: number, b: number) =>
      points[a] && points[b] ? Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y) : Infinity;
    const mr = Math.floor((rows - 1) / 2);
    const ms = Math.floor((n - 1) / 2);
    const along = gap(mr * n + ms, mr * n + ms + 1);
    const depth = rows > 1 ? gap(mr * n + ms, (mr + 1) * n + ms) : along;
    r = Math.min(along, depth) * 0.42;
  }

  const layout = { points, r };
  layoutCache.set(id, layout);
  return layout;
}

/* ------------------------------------------------------------------ *
 * Section-level summary, for the overview map
 * ------------------------------------------------------------------ */

export interface SectionSummary {
  section: Section;
  availableCount: number;
  heldCount: number;
  /** Cheapest available seat, or null when the section is gone. */
  fromPrice: number | null;
  /** Largest run of adjacent available seats anywhere in the section. */
  bestRun: number;
}

export function sectionSummary(id: string): SectionSummary | null {
  const section = sectionById(id);
  if (!section) return null;

  let availableCount = 0;
  let heldCount = 0;
  let fromPrice: number | null = null;
  let bestRun = 0;

  for (const row of seatRows(id)) {
    let run = 0;
    for (const seat of row) {
      if (seat.status === "available") {
        availableCount++;
        run++;
        bestRun = Math.max(bestRun, run);
        if (fromPrice === null || seat.price < fromPrice) fromPrice = seat.price;
      } else {
        if (seat.status === "held") heldCount++;
        run = 0;
      }
    }
  }

  return { section, availableCount, heldCount, fromPrice, bestRun };
}

/* ------------------------------------------------------------------ *
 * Listings
 * ------------------------------------------------------------------ */

export type SortKey = "price" | "rating" | "section";

/**
 * Every run of adjacent available seats long enough for the requested quantity,
 * as a sidebar listing. Derived from the seats, so the list and the map can
 * never disagree.
 */
export function listingsFor(quantity: number, sort: SortKey = "price"): Listing[] {
  const out: Listing[] = [];

  for (const section of allSections()) {
    for (const row of seatRows(section.id)) {
      let run: Seat[] = [];

      const flush = () => {
        if (run.length >= quantity) {
          const seats = run.slice(0, quantity);
          out.push({
            id: `${section.id}-${run[0].row}-${run[0].number}`,
            sectionId: section.id,
            row: run[0].row,
            rating: section.rating,
            tier: section.tier,
            price: seats[0].price,
            available: run.length,
            seats,
            ada: seats.some((s) => s.ada),
            ticketType: run[0].ticketType,
          });
        }
        run = [];
      };

      for (const seat of row) {
        if (seat.status !== "available") flush();
        else {
          // A run of seats is one listing only if it is one kind of ticket.
          if (run.length && run[0].ticketType !== seat.ticketType) flush();
          run.push(seat);
        }
      }
      flush();
    }
  }

  const sorted = out.sort((a, b) => {
    if (sort === "price") return a.price - b.price || b.rating - a.rating;
    if (sort === "rating") return b.rating - a.rating || a.price - b.price;
    return a.sectionId.localeCompare(b.sectionId, undefined, { numeric: true });
  });

  return sorted;
}

/* ------------------------------------------------------------------ *
 * Buying
 * ------------------------------------------------------------------ */

/**
 * Marks seats sold. Mutates the cached arena so the map, the listings and the
 * section summaries all reflect the purchase immediately.
 */
export function markSeatsSold(seats: Seat[]): void {
  const { seatsBySection } = arena();
  for (const seat of seats) {
    const list = seatsBySection.get(seat.sectionId);
    const found = list?.find((s) => s.id === seat.id);
    if (found) found.status = "sold";
  }
}

/**
 * Puts seats in the participant's cart. They become "held" like anyone else's
 * cart, so they drop out of the listings, and the market is told to leave them
 * alone for as long as the hold lasts.
 */
export function holdSeats(seats: Seat[]): void {
  for (const seat of seats) if (seat.status === "available") seat.status = "held";
}

/** Gives held seats back to the sale — on a swap or when the hold runs out. */
export function releaseSeats(seats: Seat[]): void {
  for (const seat of seats) if (seat.status === "held") seat.status = "available";
}

/**
 * The sale is over: everything still on sale or in someone else's cart is
 * bought. Seats in the participant's own cart are left alone — the hold is a
 * promise, and selling out does not break it.
 */
export function sellOutArena(protectedIds: Set<string>): void {
  for (const seats of arena().seatsBySection.values()) {
    for (const seat of seats) {
      // General seating sells out; wheelchair spaces stay bookable, as in real sales.
      if (seat.ada) continue;
      if (seat.status !== "sold" && !protectedIds.has(seat.id)) seat.status = "sold";
    }
  }
}

/** General-admission seats on sale (wheelchair spaces excluded) — what "sold out" is judged on. */
export function generalAvailableCount(): number {
  let n = 0;
  for (const seats of arena().seatsBySection.values()) {
    for (const seat of seats) if (seat.status === "available" && !seat.ada) n++;
  }
  return n;
}

/**
 * General seats someone could still end up with: on sale, or in another
 * buyer's cart (carts lapse and those seats come back). `mine` are the
 * participant's own held seats, which are theirs, not the sale's. The sale is
 * sold out only when this reaches zero.
 */
export function generalInPlayCount(mine: Set<string>): number {
  let n = 0;
  for (const seats of arena().seatsBySection.values()) {
    for (const seat of seats) {
      if (seat.ada || mine.has(seat.id)) continue;
      if (seat.status === "available" || seat.status === "held") n++;
    }
  }
  return n;
}

/**
 * Test harness (task 3): make these seats ordinary seats for the rest of the
 * session. Used before the friend's message, so a participant who happens to
 * pick a wheelchair space still has a reason to change seats once they learn
 * one is needed. The arena is rebuilt every session, so this never leaks.
 */
export function makeStandardSeats(seats: Seat[]): void {
  for (const seat of seats) seat.ada = false;
}

/** Wheelchair spaces still on sale; they stay bookable after a sell-out. */
export function accessibleAvailableCount(): number {
  let n = 0;
  for (const seats of arena().seatsBySection.values()) {
    for (const seat of seats) if (seat.ada && seat.status === "available") n++;
  }
  return n;
}

/** Every seat on sale right now, across the arena. */
export function arenaAvailableCount(): number {
  let n = 0;
  for (const seats of arena().seatsBySection.values()) {
    for (const seat of seats) if (seat.status === "available") n++;
  }
  return n;
}

/* ------------------------------------------------------------------ *
 * The map during the queue
 * ------------------------------------------------------------------ */

/*
 * While the participant waits in the queue, the view-only map shows the sale
 * happening: everything on sale at the start, then seats going into carts and
 * selling as the people ahead buy. It is driven by queue progress and ends
 * exactly on the arena's starting state, so the map they then shop from is
 * the one they watched arrive.
 *
 * Each seat already sold (or in a cart) at hand-off gets a moment in the
 * queue when that happens. Better sections sell earlier; a seat spends a short
 * stretch in someone's cart before it sells.
 */
let queueBase: Map<string, SeatStatus> | null = null;
let queueApplied: number | null = null;

/** Share of the queue a seat sits in a cart before it sells. */
const CART_STRETCH = 0.05;

/** Deterministic 0..1 per seat, so every session replays the same sale. */
function unit(id: string): number {
  return (hashString(id + ":queue") % 100000) / 100000;
}

/**
 * Sets every seat to how it looked at `progress` (0 -> 1) through the queue.
 * Idempotent; cheap to call every tick. Progress 1 restores the arena's
 * starting state exactly.
 */
export function applyQueueProgress(progress: number): void {
  const p = clamp(progress, 0, 1);
  if (queueApplied === p) return;
  const a = arena();
  if (!queueBase) {
    queueBase = new Map();
    for (const seats of a.seatsBySection.values()) for (const seat of seats) queueBase.set(seat.id, seat.status);
  }
  for (const section of a.sections) {
    const seats = a.seatsBySection.get(section.id) ?? [];
    // Rating 5 sells across the first ~60% of the queue, rating 1 across all of it.
    const pace = 0.6 + (5 - section.rating) * 0.1;
    for (const seat of seats) {
      const base = queueBase.get(seat.id) ?? seat.status;
      if (section.offSale || base === "available") {
        seat.status = base;
        continue;
      }
      const at = unit(seat.id) * pace * (1 - CART_STRETCH);
      if (base === "sold") {
        seat.status = p >= at + CART_STRETCH ? "sold" : p >= at ? "held" : "available";
      } else {
        seat.status = p >= at ? "held" : "available";
      }
    }
  }
  queueApplied = p;
}

/** Puts the arena back to its starting state after the queue preview. */
export function endQueuePreview(): void {
  if (queueApplied !== null && queueApplied < 1) applyQueueProgress(1);
}

/* ------------------------------------------------------------------ *
 * The live market
 * ------------------------------------------------------------------ */

export interface MarketChange {
  seat: Seat;
  from: SeatStatus;
  to: SeatStatus;
}

/**
 * Other buyers acting for one tick. Mutates the arena in place and reports
 * what changed.
 *
 * @param tick         tick number, seeding this tick's randomness so a session
 *                     replays the same market given the same actions
 * @param focusId      section the participant is looking at, which gets a few
 *                     extra changes so the activity is visible where they are
 * @param pickedIds    seats the participant has picked but not carted — at risk
 * @param protectedIds seats in the participant's cart — never touched
 */
export function marketTick(
  tick: number,
  focusId: string | null,
  pickedIds: Set<string>,
  protectedIds: Set<string>
): MarketChange[] {
  const m = ticketing.market;
  const rng = makeRng(ticketing.seed * 31 + tick * 104729);
  const { sections, seatsBySection } = arena();
  const changes: MarketChange[] = [];

  const weightTotal = m.toHeld + m.heldToSold + m.heldToAvailable;

  const apply = (seat: Seat, to: SeatStatus) => {
    changes.push({ seat, from: seat.status, to });
    seat.status = to;
  };

  // Seats other buyers could put in a cart, arena-wide. Late in a tight sale
  // most sections are empty, and sampling one at random would mostly miss —
  // the market would stall just before selling out instead of finishing.
  // The same for seats in other buyers' carts, which complete or lapse. Sampled
  // per section they were mostly missed late in the sale (a section with one
  // cart left is rarely hit), so carts lingered for many minutes and the sale
  // dragged on long after the designed sell-out.
  const open: Seat[] = [];
  const carted: Seat[] = [];
  for (const seats of seatsBySection.values()) {
    for (const seat of seats) {
      // Other buyers don't take wheelchair spaces.
      if (seat.ada || protectedIds.has(seat.id) || pickedIds.has(seat.id)) continue;
      if (seat.status === "available") open.push(seat);
      else if (seat.status === "held") carted.push(seat);
    }
  }
  const takeFrom = (pool: Seat[], status: SeatStatus) => {
    while (pool.length) {
      const i = Math.floor(rng() * pool.length);
      const seat = pool[i];
      pool[i] = pool[pool.length - 1];
      pool.pop();
      if (seat.status === status) return seat;
    }
    return null;
  };

  const oneEvent = (sectionId: string, focused: boolean) => {
    const seats = seatsBySection.get(sectionId);
    if (!seats?.length) return;

    const roll = rng() * weightTotal;
    const from: SeatStatus = roll < m.toHeld ? "available" : "held";
    const to: SeatStatus =
      roll < m.toHeld ? "held" : roll < m.toHeld + m.heldToSold ? "sold" : "available";

    if (!focused) {
      const seat = from === "available" ? takeFrom(open, "available") : takeFrom(carted, "held");
      if (seat) apply(seat, to);
      return;
    }

    // Sample for a seat in the right state rather than scanning, so cost stays
    // flat however big the arena is.
    for (let attempt = 0; attempt < 24; attempt++) {
      const seat = seats[Math.floor(rng() * seats.length)];
      if (seat.status !== from || seat.ada || protectedIds.has(seat.id) || pickedIds.has(seat.id)) continue;
      apply(seat, to);
      return;
    }
  };

  for (let i = 0; i < m.eventsPerTick; i++) {
    oneEvent(sections[Math.floor(rng() * sections.length)].id, false);
  }
  if (focusId) {
    for (let i = 0; i < m.focusEventsPerTick; i++) oneEvent(focusId, true);
  }

  // Occasionally someone else gets to the participant's pick first. Taken into
  // a cart rather than sold outright: that is what actually happens, and it
  // means the seat may come back.
  if (pickedIds.size && rng() < m.selectedRisk) {
    const ids = [...pickedIds];
    const victimId = ids[Math.floor(rng() * ids.length)];
    for (const seats of seatsBySection.values()) {
      const seat = seats.find((s) => s.id === victimId);
      if (seat && seat.status === "available") {
        apply(seat, rng() < 0.5 ? "held" : "sold");
        break;
      }
    }
  }

  return changes;
}

/**
 * The closest replacement for a pick that was just taken: same section if it
 * can still seat the group, otherwise the same rating at the nearest price.
 */
export function closestAlternative(
  lost: Seat[],
  quantity: number,
  /** Only consider listings that pass this — the participant's preferences. */
  accept: (listing: Listing) => boolean = () => true
): Listing | null {
  if (!lost.length) return null;
  const section = sectionById(lost[0].sectionId);
  const price = lost[0].price;
  const listings = listingsFor(quantity, "price").filter(accept);

  const byCloseness = (a: Listing, b: Listing) =>
    Math.abs(a.price - price) - Math.abs(b.price - price);

  const sameSection = listings.filter((l) => l.sectionId === lost[0].sectionId).sort(byCloseness);
  if (sameSection.length) return sameSection[0];

  const sameRating = listings.filter((l) => l.rating === section?.rating).sort(byCloseness);
  return sameRating[0] ?? listings.sort(byCloseness)[0] ?? null;
}

/** Price breakdown for an order, honouring the all-in pricing setting. */
export function orderTotals(seats: Seat[]) {
  const listed = seats.reduce((sum, s) => sum + s.price, 0);

  // Normally ticketing.allInPricing; the test harness can switch it per task.
  if (getSettings().filters.feesIncluded) {
    // The listed price already contains fees and tax; the breakdown only shows
    // what share of it each is, so the total never moves between screens.
    const tax = Math.round((listed * ticketing.taxRate) / (1 + ticketing.taxRate));
    const fees = Math.round((listed - tax) * ticketing.feeRate);
    return { subtotal: listed - fees - tax, fees, tax, total: listed, allIn: true };
  }

  const fees = Math.round(listed * ticketing.feeRate);
  const tax = Math.round((listed + fees) * ticketing.taxRate);
  return { subtotal: listed, fees, tax, total: listed + fees + tax, allIn: false };
}
