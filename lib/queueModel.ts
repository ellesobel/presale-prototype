/**
 * The queue simulation.
 *
 * The line is modelled as a schedule of individual people reaching the front,
 * each buying some number of tickets. Everything on the card is read off that
 * one schedule:
 *
 *   people ahead      — how many of them have not been served yet
 *   tickets remaining — inventory minus what those people actually bought
 *   time left         — an *estimate*: people ahead × how long each has
 *                       recently been taking
 *   chance            — an *estimate*: how likely it is that tickets are still
 *                       left at your turn, given recent order sizes
 *
 * The two estimates watch the same recent stretch of the line, so they agree:
 * when people ahead start buying bigger orders, the chance dips; when the line
 * slows, the clock runs slower. Both are smoothed so they drift, not jump.
 *
 * Randomness is seeded, so the simulation is realistic and still identical in
 * every session. Two participants see the same numbers at the same moments,
 * which is what makes their sessions comparable.
 *
 * Pure and free of React, so it can be reasoned about and tested on its own.
 */

import { queueSim, ticketing, timing } from "../config/prototypeConfig";
import { clamp, makeRng } from "./rng";
import { arenaAvailableCount } from "./seatMapModel";

export interface QueueSnapshot {
  /** 0 -> 1, how far through the line the participant is. */
  progress: number;
  peopleAhead: number;
  ticketsRemaining: number;
  /** The figure shown on the card: an estimate, not a countdown. */
  secondsLeft: number;
  /** Estimated chance of getting tickets, a percentage in `chanceStep`s. */
  chance: number;
  /** True once inventory has actually run out. */
  soldOut: boolean;
}

/** Picks a ticket quantity from the configured mix. */
function drawTicketCount(r: number): number {
  let cumulative = 0;
  for (const band of queueSim.purchaseMix) {
    cumulative += band.share;
    if (r < cumulative) return band.tickets;
  }
  return queueSim.purchaseMix[queueSim.purchaseMix.length - 1].tickets;
}

/** Mean and variance of one order under the configured mix — the prior. */
function mixStats(): { mean: number; variance: number } {
  let mean = 0;
  let square = 0;
  for (const band of queueSim.purchaseMix) {
    mean += band.tickets * band.share;
    square += band.tickets * band.tickets * band.share;
  }
  return { mean, variance: square - mean * mean };
}

/* ------------------------------------------------------------------ *
 * The schedule
 * ------------------------------------------------------------------ */

interface Schedule {
  /** Simulated second at which each person reaches the front. Ascending. */
  times: Float64Array;
  /** Running total of tickets sold once person i has been served. */
  soldAfter: Int32Array;
  total: number;
  /**
   * Inventory when the participant joins: whatever the arena has on sale when
   * they reach the front, plus everything the people ahead of them buy on the
   * way. So the last "tickets remaining" figure in the queue is exactly the
   * number of seats on the map — the two stages tell one story.
   */
  startInventory: number;
  /** The displayed estimates, precomputed at every SERIES_STEP. */
  secondsSeries: Float64Array;
  /** Odds series per ticket quantity, built the first time each is asked for. */
  chanceByQuantity: Map<number, Float64Array>;
}

/** Resolution of the precomputed estimates, in simulated seconds. */
const SERIES_STEP = 0.25;

let cached: Schedule | null = null;

/**
 * Builds the whole queue once, then everything else is a lookup.
 *
 * Service speed is a random walk rather than independent per-person noise, so
 * the line has visible fast and slow stretches — "moods" — instead of white
 * noise that averages out to a constant rate. The resulting intervals are then
 * scaled so the last person is served exactly as the queue stage ends, which
 * keeps the simulation in step with the stage machine.
 */
function buildSchedule(): Schedule {
  const n = queueSim.peopleAheadStart;
  const rng = makeRng(queueSim.seed);

  const intervals = new Float64Array(n);
  let pace = 1;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    pace *= 1 + (rng() - 0.5) * queueSim.paceDrift;
    // Keep the line plausible: never seizing up, never teleporting.
    pace = Math.min(2.2, Math.max(0.45, pace));
    const gap = 1 / pace;
    intervals[i] = gap;
    sum += gap;
  }

  const scale = timing.queueSeconds / sum;
  const times = new Float64Array(n);
  const soldAfter = new Int32Array(n);
  let t = 0;
  let sold = 0;
  for (let i = 0; i < n; i++) {
    t += intervals[i] * scale;
    times[i] = t;
    let count = drawTicketCount(rng());
    // The mid-line surge of bigger orders. Drawn every time so the rest of the
    // schedule does not reshuffle when the surge is tuned.
    const surge = queueSim.demandSurge * Math.sin((Math.PI * i) / n) ** 2;
    if (rng() < surge) count = Math.min(4, count + 1);
    sold += count;
    soldAfter[i] = sold;
  }

  // Built before stage 3 opens, so the arena is still in its initial state.
  // Normally inventory covers everyone ahead with the map's seats left over.
  // The test harness's long-queue task can scale it down so the sale runs out
  // before the participant's turn (low odds).
  const startInventory = Math.round((arenaAvailableCount() + sold) * inventoryFactor);
  const base = { times, soldAfter, total: n, startInventory };
  const est = buildEstimates(base, ticketing.defaultQuantity);
  return {
    ...base,
    secondsSeries: est.secondsSeries,
    chanceByQuantity: new Map([[ticketing.defaultQuantity, est.chanceSeries]]),
  };
}

function schedule(): Schedule {
  if (!cached) cached = buildSchedule();
  return cached;
}

/** Testing hook: forces the schedule to rebuild after config changes. */
/** 1 = normal. Below 1, tickets run out before the participant reaches the front. */
let inventoryFactor = 1;

/** Test harness: set the sale's ticket supply relative to normal, then rebuild. */
export function setInventoryFactor(factor: number): void {
  inventoryFactor = factor;
  cached = null;
}

export function resetSchedule(): void {
  cached = null;
}

type Line = Pick<Schedule, "times" | "soldAfter" | "total" | "startInventory">;

/** How many people have been served by time `t`. Binary search. */
function servedBy(line: Line, t: number): number {
  const { times, total } = line;
  if (t <= 0) return 0;
  if (t >= timing.queueSeconds) return total;

  let lo = 0;
  let hi = total;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function soldThrough(line: Line, served: number): number {
  return served === 0 ? 0 : line.soldAfter[served - 1];
}

/* ------------------------------------------------------------------ *
 * The estimates
 * ------------------------------------------------------------------ */

/** Standard normal CDF (Abramowitz–Stegun 7.1.26), accurate to ~1e-7. */
function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const k = 1 / (1 + 0.3275911 * x);
  const poly = k * (0.254829592 + k * (-0.284496736 + k * (1.421413741 + k * (-1.453152073 + k * 1.061405429))));
  const erf = 1 - poly * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

/**
 * What a real queue system would conclude at time `t` from what it has seen:
 * the recent stretch of the line, blended with the configured averages until
 * enough people have been watched.
 */
function rawEstimates(line: Line, t: number, prior: { mean: number; variance: number }, quantity: number) {
  const served = servedBy(line, t);
  const ahead = line.total - served;
  const remaining = line.startInventory - soldThrough(line, served);

  const from = Math.max(0, t - queueSim.estimateWindowSeconds);
  const firstInWindow = servedBy(line, from);
  const watched = served - firstInWindow;
  const span = t - from;
  const weight = queueSim.priorPeople;

  // Seconds per person.
  const priorGap = timing.queueSeconds / line.total;
  const gap = (priorGap * weight + span) / (weight + watched);

  // Tickets per order.
  const boughtInWindow = soldThrough(line, served) - soldThrough(line, firstInWindow);
  const perPerson = (prior.mean * weight + boughtInWindow) / (weight + watched);

  // The cap stops a stalled line showing an absurd figure; a deliberately long
  // queue (the harness's long-queue task) raises it to fit.
  const seconds = Math.min(ahead * gap, Math.max(queueSim.maxEstimateSeconds, timing.queueSeconds * 1.5));

  // Tickets left at your turn ~ remaining − demand of everyone ahead. The
  // spread combines the order-to-order variance with doubt about the
  // projection itself, which shrinks as fewer people are left to project.
  const demand = ahead * perPerson;
  const spread = Math.sqrt(ahead * prior.variance + (queueSim.chanceUncertainty * demand) ** 2) + 1;
  // Odds for an order of the default size (what the odds levels are tuned
  // for)...
  const base = normalCdf((remaining - demand - ticketing.defaultQuantity) / spread);
  // ...scaled to the participant's own order. In a sale this size a few extra
  // tickets barely dent the total, but each one has to come out of the same
  // thinning pockets of seats, so a bigger order is likelier to come up
  // short. Each ticket past the first counts as a fraction
  // (`groupOddsExponent`) of another independent draw. The default quantity
  // reads exactly as before; fewer tickets read higher, more read lower.
  const orderWeight = (q: number) => 1 + queueSim.groupOddsExponent * (Math.max(1, q) - 1);
  const chance = 100 * base ** (orderWeight(quantity) / orderWeight(ticketing.defaultQuantity));

  return { seconds, chance };
}

/**
 * Runs both estimates forward through the whole queue once, applying the
 * smoothing, so the figure at any moment is a lookup and identical every
 * session.
 */
function buildEstimates(line: Line, quantity: number): { secondsSeries: Float64Array; chanceSeries: Float64Array } {
  const steps = Math.ceil(timing.queueSeconds / SERIES_STEP) + 1;
  const secondsSeries = new Float64Array(steps);
  const chanceSeries = new Float64Array(steps);
  const prior = mixStats();
  const dt = SERIES_STEP;

  const timerPull = 1 - Math.exp(-dt / queueSim.timerSmoothingSeconds);
  const chancePull = 1 - Math.exp(-dt / queueSim.chanceSmoothingSeconds);
  const timerLimit = queueSim.timerMaxNudge * dt;
  const chanceLimit = queueSim.chanceMaxRate * dt;

  const step = queueSim.chanceStep;
  let shownSeconds = 0;
  let shownChance = 0;
  let steppedChance = 0;
  for (let k = 0; k < steps; k++) {
    const t = Math.min(k * dt, timing.queueSeconds);
    const raw = rawEstimates(line, t, prior, quantity);

    if (k === 0) {
      shownSeconds = raw.seconds;
      shownChance = raw.chance;
      steppedChance = Math.round(raw.chance / step) * step;
    } else {
      // The clock counts down, then is steered toward the fresh estimate by a
      // bounded nudge: it can run slow or fast for a while, never leap.
      shownSeconds -= dt;
      shownSeconds += clamp((raw.seconds - shownSeconds) * timerPull, -timerLimit, timerLimit);
      shownChance += clamp((raw.chance - shownChance) * chancePull, -chanceLimit, chanceLimit);
    }

    // Converge on the truth at the end. An estimate is free to be wrong in the
    // middle — that is the point — but at the hand-off it has to agree with
    // reality, or the clock reads 0:03 as the queue opens and it feels like a
    // stall. Blended in, so the convergence itself never shows as a jump.
    const trueRemaining = Math.max(0, timing.queueSeconds - t);
    const w = Math.min(1, trueRemaining / queueSim.timerConvergeSeconds);
    secondsSeries[k] = Math.max(0, shownSeconds * w + trueRemaining * (1 - w));
    // Hysteresis: move to a new step only once 60% of the way past the edge.
    if (Math.abs(shownChance - steppedChance) >= step * 0.6) {
      steppedChance = Math.round(shownChance / step) * step;
    }
    chanceSeries[k] = clamp(steppedChance, queueSim.chanceFloor, queueSim.chanceCeiling);
  }

  return { secondsSeries, chanceSeries };
}

/** The odds series for this many tickets. */
function chanceSeriesFor(line: Schedule, quantity: number): Float64Array {
  let series = line.chanceByQuantity.get(quantity);
  if (!series) {
    series = buildEstimates(line, quantity).chanceSeries;
    line.chanceByQuantity.set(quantity, series);
  }
  return series;
}

function seriesAt(series: Float64Array, t: number): number {
  const k = Math.min(series.length - 1, Math.max(0, Math.floor(t / SERIES_STEP)));
  return series[k];
}

/** The time-left figure at simulated second `t` of the queue. */
export function estimateSeconds(t: number): number {
  // Test harness (long-queue task): an estimate that starts too low, counts
  // down normally, then jumps up to the real figure at `jumpAt`.
  if (estimateOverride && t < estimateOverride.jumpAtSeconds) {
    return Math.max(0, estimateOverride.startSeconds - t);
  }
  return seriesAt(schedule().secondsSeries, t);
}

let estimateOverride: { startSeconds: number; jumpAtSeconds: number } | null = null;

/** Test harness: make the time-left estimate start at `startSeconds` until `jumpAtSeconds` (null = normal). */
export function setEstimateOverride(o: { startSeconds: number; jumpAtSeconds: number } | null): void {
  estimateOverride = o;
}

/* ------------------------------------------------------------------ *
 * Public snapshot
 * ------------------------------------------------------------------ */

/**
 * The single source of truth for what the queue card displays.
 *
 * @param elapsedSeconds simulated seconds spent in the queue so far
 */
export function queueSnapshot(elapsedSeconds: number, quantity: number = ticketing.defaultQuantity): QueueSnapshot {
  const line = schedule();
  const t = Math.max(0, elapsedSeconds);

  const served = servedBy(line, t);
  const remaining = line.startInventory - soldThrough(line, served);

  return {
    progress: line.total === 0 ? 1 : served / line.total,
    peopleAhead: line.total - served,
    ticketsRemaining: Math.max(0, remaining),
    secondsLeft: estimateSeconds(t),
    chance: Math.round(seriesAt(chanceSeriesFor(line, quantity), t)),
    soldOut: remaining <= 0,
  };
}

/**
 * What the current settings actually produce, for the moderator panel — mainly
 * so it is obvious before a session whether the sale will run out of tickets
 * before the participant reaches the front.
 */
export function simulationSummary() {
  const { total, soldAfter, startInventory } = schedule();
  const totalSold = total === 0 ? 0 : soldAfter[total - 1];
  const atFront = startInventory - totalSold;
  return {
    peopleServed: total,
    ticketsSold: totalSold,
    averagePerPerson: total === 0 ? 0 : totalSold / total,
    ticketsAtFront: atFront,
    sellsOut: atFront <= 0,
  };
}
