/**
 * Usability-testing harness: test settings, the /admin <-> /participant sync,
 * and the session event log.
 *
 * The site reads its behaviour from `getSettings()` / `useSettings()`. On `/`
 * nothing ever changes them, so they stay at DEFAULT_SETTINGS — which
 * reproduce the prototype's normal behaviour exactly. On /participant they
 * are the active task's settings, kept live from /admin.
 *
 * Sync: both pages run in the same browser on one laptop. Shared state lives
 * in localStorage (so a refresh keeps it), and a BroadcastChannel tells the
 * other window something changed. No server.
 */

import { useEffect, useState, useSyncExternalStore } from "react";
import { ticketing } from "../config/prototypeConfig";
import type { TicketPrefs } from "./preferences";

/* ------------------------------------------------------------------ *
 * Settings
 * ------------------------------------------------------------------ */

export type TaskId = "filters" | "seatTaken" | "change" | "longQueue";
// The tasks the admin page offers. The long-queue task (4) is retired: its
// code and settings remain, but it can no longer be started.
export const TASKS: TaskId[] = ["filters", "seatTaken", "change"];
export const TASK_NAMES: Record<TaskId, string> = {
  filters: "1. Filters",
  seatTaken: "2. Seat taken while viewing",
  change: "3. Change selection & checkout",
  longQueue: "4. Long queue — leave or stay",
};

export type FilterKey = "price" | "levels" | "ticketTypes" | "ada";

export interface FilterSettings {
  /** normal | slow results | changing one filter resets the others | one filter is ignored. */
  mode: "normal" | "slow" | "resetOthers" | "ignoreOne";
  delayMs: number;
  ignored: FilterKey;
  /** Listed prices include fees (true) or fees are added at checkout (false). */
  feesIncluded: boolean;
}

export interface SeatTakenSettings {
  /** natural = other buyers take an unsaved pick at random (normal behaviour). */
  trigger: "natural" | "afterSeconds" | "onAddToCart" | "manual";
  afterSeconds: number;
  notify: "banner" | "modal" | "silent";
  message: string;
  /** autoMove = move the pick to the closest equivalent (normal behaviour). */
  recovery: "autoMove" | "suggest" | "none";
  holdTimer: boolean;
  holdSeconds: number;
}

export interface ChangeSettings {
  interruption: "off" | "onCheckout" | "manual";
  interruptionSender: string;
  interruptionMessage: string;
  /** cart = "Change Seats" keeps the cart held while browsing (normal); mapOnly = remove and re-pick. */
  swapFrom: "cart" | "mapOnly";
  timerResetsOnChange: boolean;
  /** quiet = the new total simply appears (normal); clear = old -> new total called out. */
  priceChange: "quiet" | "clear";
  friction: "standard" | "extraStep" | "validationError";
}

export interface LongQueueSettings {
  /** How long the queue really takes, in minutes. */
  queueMinutes: number;
  /** Ticket supply relative to demand: 1 = normal; below 1 the sale sells out before the participant's turn. */
  supply: number;
  /** The time-left estimate starts here (minutes) instead of the truth; 0 = accurate from the start. */
  estimateStartMinutes: number;
  /** Minutes into the queue at which the estimate jumps up to the real figure. */
  jumpAtMinutes: number;
}

export interface Settings {
  filters: FilterSettings;
  seatTaken: SeatTakenSettings;
  change: ChangeSettings;
  longQueue: LongQueueSettings;
}

/** Exactly the prototype's normal behaviour. */
export const DEFAULT_SETTINGS: Settings = {
  filters: { mode: "normal", delayMs: 2500, ignored: "levels", feesIncluded: ticketing.allInPricing },
  seatTaken: {
    trigger: "natural",
    afterSeconds: 20,
    notify: "banner",
    message: "Your seats were taken.",
    recovery: "autoMove",
    holdTimer: true,
    holdSeconds: ticketing.checkoutSeconds,
  },
  change: {
    interruption: "off",
    interruptionSender: "Sam",
    interruptionMessage:
      "Bad news!! I just broke my leg 😩😩😩 I think I'm gna be in a wheelchair for the concert. Is it too late to switch us to accessible (ADA) seats????",
    swapFrom: "cart",
    timerResetsOnChange: false,
    priceChange: "quiet",
    friction: "standard",
  },
  longQueue: { queueMinutes: 1, supply: 1, estimateStartMinutes: 0, jumpAtMinutes: 0 },
};

let current: Settings = DEFAULT_SETTINGS;
const listeners = new Set<() => void>();

export function getSettings(): Settings {
  return current;
}

export function setSettings(next: Settings): void {
  current = next;
  listeners.forEach((l) => l());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => DEFAULT_SETTINGS
  );
}

/** Filters as the results actually apply them: with "ignore one", that filter is dropped. */
export function effectivePrefs(prefs: TicketPrefs): TicketPrefs {
  const f = current.filters;
  if (f.mode !== "ignoreOne") return prefs;
  switch (f.ignored) {
    case "price":
      return { ...prefs, minPrice: null, maxPrice: null };
    case "levels":
      return { ...prefs, levels: [] };
    case "ticketTypes":
      return { ...prefs, ticketTypes: [] };
    case "ada":
      return { ...prefs, adaOnly: false };
  }
}

/** Which filter groups differ between two preference sets. */
export function changedFilters(a: TicketPrefs, b: TicketPrefs): string[] {
  const out: string[] = [];
  if (a.quantity !== b.quantity) out.push("quantity");
  if (a.sort !== b.sort) out.push("sort");
  if (a.minPrice !== b.minPrice || a.maxPrice !== b.maxPrice) out.push("price");
  if (a.levels.join() !== b.levels.join()) out.push("levels");
  if (a.ticketTypes.join() !== b.ticketTypes.join()) out.push("ticketTypes");
  if (a.adaOnly !== b.adaOnly) out.push("ada");
  return out;
}

/**
 * "Resets when another filter changes": changing one filter clears the other
 * filters (price, level, ticket type, ADA). Quantity and sort are kept.
 */
export function applyFilterRule(prev: TicketPrefs, next: TicketPrefs): TicketPrefs {
  if (current.filters.mode !== "resetOthers") return next;
  const changed = changedFilters(prev, next).filter((k) => k !== "quantity" && k !== "sort");
  if (changed.length !== 1) return next;
  const keep = changed[0];
  return {
    ...next,
    minPrice: keep === "price" ? next.minPrice : null,
    maxPrice: keep === "price" ? next.maxPrice : null,
    levels: keep === "levels" ? next.levels : [],
    ticketTypes: keep === "ticketTypes" ? next.ticketTypes : [],
    adaOnly: keep === "ada" ? next.adaOnly : false,
  };
}

/* ------------------------------------------------------------------ *
 * What the queue card is showing right now
 * ------------------------------------------------------------------ *
 * Published by the site every render while in the queue, so the participant
 * page can log exactly what was on screen when someone gives up.
 */
export interface QueueReading {
  shownSecondsLeft: number;
  shownOdds: number;
  peopleAhead: number;
  ticketsRemaining: number;
  soldOut: boolean;
  secondsInQueue: number;
  trueSecondsLeft: number;
}

let queueReading: QueueReading | null = null;
export function setQueueReading(r: QueueReading | null): void {
  queueReading = r;
}
export function getQueueReading(): QueueReading | null {
  return queueReading;
}

/* ------------------------------------------------------------------ *
 * Shared harness state (admin <-> participant)
 * ------------------------------------------------------------------ */

export interface Session {
  id: string;
  participantId: string;
  task: TaskId;
  /** Changes on every Start / Reset, so the participant view starts fresh. */
  nonce: number;
  createdAt: number;
}

export interface HarnessState {
  configs: { filters: FilterSettings; seatTaken: SeatTakenSettings; change: ChangeSettings; longQueue: LongQueueSettings };
  prompts: Record<TaskId, string>;
  /** Seconds of queue before tasks 2 and 3 (task 1 runs the full flow). */
  shortQueueSeconds: number;
  session: Session | null;
}

export const DEFAULT_HARNESS: HarnessState = {
  configs: {
    filters: { ...DEFAULT_SETTINGS.filters },
    seatTaken: { ...DEFAULT_SETTINGS.seatTaken, trigger: "afterSeconds", afterSeconds: 20 },
    change: { ...DEFAULT_SETTINGS.change, interruption: "onCheckout" },
    longQueue: { queueMinutes: 15, supply: 0.8, estimateStartMinutes: 8, jumpAtMinutes: 3 },
  },
  /*
   * Each scenario gives the participant a person to be, a reason to care and
   * a constraint, so they act as they would for real — and a different kind
   * of pressure each time: rules to follow (1), something to win (2), someone
   * else involved (3), a clock (4). The first line is a headline, shown bold.
   * Only task 3 forewarns its interruption (a text may arrive); none says what
   * will go wrong.
   */
  prompts: {
    filters:
      "Budget Concert\nYou're a college student planning to see Noah Kahan with your roommate, Jordan. You've agreed to spend no more than $150 per ticket, including fees, and you'd like to sit in the 100-level. Beyond that, shop the way you would with your own money: decide what matters most to you in a seat and pick the two you'd actually be happy with.\n\nTickets are expected to sell quickly, so be ready to act as soon as sales begin. Find two seats next to each other and add them to your cart.",
    seatTaken:
      "A Birthday Surprise\nYour best friend Maya turns 25 the week of the Noah Kahan concert, and you're surprising her with a night out for the whole group: you, Maya, and two other friends. You need four tickets and have a budget of $300 per ticket, including fees. You want to be as close to the stage as possible.\n\nTickets are selling fast, so finish checking out as quickly as you can. If anything needs fixing along the way, handle it the way you would for a real gift.",
    change:
      "A Night Out with Sam\nYou and your friend Sam have been going to concerts together since high school, and you're planning to see Noah Kahan together. Decide what you'd want from a night out with Sam, including what you'd really spend. Then find two seats next to each other that you think would work well for both of you, and purchase them.\n\nWhile you shop, you may get a text from Sam with updated seating preferences. Take the new information into account when choosing your tickets.",
    longQueue:
      "Tickets on your lunch break\nYou're at work on your lunch break and decide to try to get tickets to the Noah Kahan concert. Your lunch break ends in approximately 10 minutes, and you'll need to return to your desk by then.\n\nUse your available time to try to purchase tickets. If you decide to stop before your break ends, use the button at the bottom of the screen to indicate you're finished.",
  },
  shortQueueSeconds: 30,
  session: null,
};

/** The settings a task runs with: normal behaviour, plus that task's section. */
export function settingsFor(state: HarnessState, task: TaskId): Settings {
  return { ...DEFAULT_SETTINGS, [task]: state.configs[task] };
}

const STATE_KEY = "harness:state";
const CHANNEL = "presale-harness";

type Message =
  | { kind: "state" }
  | { kind: "log"; sessionId: string }
  | { kind: "cmd"; cmd: HarnessCommand };

export type HarnessCommand = "takeSeat" | "endHold" | "triggerError" | "interrupt" | "endTask";

/** Window event the shop listens for, carrying a HarnessCommand. */
export const HARNESS_CMD_EVENT = "harness:cmd";

let channel: BroadcastChannel | null = null;
function bus(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  if (!channel) channel = new BroadcastChannel(CHANNEL);
  return channel;
}

/** Same-window echo: a BroadcastChannel never delivers to its own sender. */
const LOCAL_EVENT = "harness:local";

function post(msg: Message) {
  bus()?.postMessage(msg);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(LOCAL_EVENT, { detail: msg }));
}

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: the session still runs, it just isn't saved */
  }
}

/**
 * Bumped whenever the default scenario or message wording changes, so text
 * saved in this browser from an older version is replaced by the new defaults.
 */
const DEFAULTS_VERSION = 7;

export function readHarness(): HarnessState {
  if (typeof window === "undefined") return DEFAULT_HARNESS;
  const raw = readJSON<Partial<HarnessState> & { defaultsVersion?: number }>(STATE_KEY, {});
  // Older saved state: keep the running session, take everything else fresh.
  const saved: Partial<HarnessState> = raw.defaultsVersion === DEFAULTS_VERSION ? raw : { session: raw.session ?? null };
  return {
    ...DEFAULT_HARNESS,
    ...saved,
    configs: {
      filters: { ...DEFAULT_HARNESS.configs.filters, ...saved.configs?.filters },
      seatTaken: { ...DEFAULT_HARNESS.configs.seatTaken, ...saved.configs?.seatTaken },
      change: { ...DEFAULT_HARNESS.configs.change, ...saved.configs?.change },
      longQueue: { ...DEFAULT_HARNESS.configs.longQueue, ...saved.configs?.longQueue },
    },
    prompts: { ...DEFAULT_HARNESS.prompts, ...saved.prompts },
  };
}

export function writeHarness(next: HarnessState): void {
  writeJSON(STATE_KEY, { ...next, defaultsVersion: DEFAULTS_VERSION });
  post({ kind: "state" });
}

/** Live harness state; re-reads whenever the other window changes it. */
export function useHarnessState(): HarnessState {
  const [state, setState] = useState<HarnessState>(DEFAULT_HARNESS);
  useEffect(() => {
    const refresh = () => setState(readHarness());
    refresh();
    const b = bus();
    const onMsg = (e: MessageEvent<Message>) => {
      if (e.data?.kind === "state") refresh();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STATE_KEY) refresh();
    };
    const onLocal = (e: Event) => {
      if ((e as CustomEvent<Message>).detail?.kind === "state") refresh();
    };
    b?.addEventListener("message", onMsg);
    window.addEventListener("storage", onStorage);
    window.addEventListener(LOCAL_EVENT, onLocal);
    return () => {
      b?.removeEventListener("message", onMsg);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(LOCAL_EVENT, onLocal);
    };
  }, []);
  return state;
}

/** Admin -> participant manual overrides. */
export function sendCommand(cmd: HarnessCommand): void {
  post({ kind: "cmd", cmd });
}

/** Participant side: re-dispatches admin commands as window events for the shop. */
export function useCommandRelay(onCommand?: (cmd: HarnessCommand) => void): void {
  useEffect(() => {
    const b = bus();
    const onMsg = (e: MessageEvent<Message>) => {
      if (e.data?.kind !== "cmd") return;
      onCommand?.(e.data.cmd);
      window.dispatchEvent(new CustomEvent(HARNESS_CMD_EVENT, { detail: e.data.cmd }));
    };
    b?.addEventListener("message", onMsg);
    return () => b?.removeEventListener("message", onMsg);
  }, [onCommand]);
}

/* ------------------------------------------------------------------ *
 * Event log
 * ------------------------------------------------------------------ */

export interface LogEvent {
  /** Epoch ms. */
  t: number;
  source: "participant" | "moderator";
  type: string;
  detail?: Record<string, unknown>;
}

/** Participant and moderator write separate keys, so the two windows never overwrite each other. */
const pKey = (id: string) => `harness:plog:${id}`;
const mKey = (id: string) => `harness:mlog:${id}`;
const SESSIONS_KEY = "harness:sessions";

let logSession: string | null = null;

/** Participant page: which session `logEvent` writes to (null = logging off, as on `/`). */
export function setLogSession(id: string | null): void {
  logSession = id;
}

/** Records a participant event. A no-op outside a harness session. */
export function logEvent(type: string, detail?: Record<string, unknown>): void {
  if (!logSession || typeof window === "undefined") return;
  const id = logSession;
  const list = readJSON<LogEvent[]>(pKey(id), []);
  const now = Date.now();
  // React strict mode runs effects twice in development: drop an identical
  // event logged a moment ago.
  const last = list[list.length - 1];
  if (last && last.type === type && now - last.t < 300 && JSON.stringify(last.detail) === JSON.stringify(detail)) return;
  list.push({ t: now, source: "participant", type, detail });
  writeJSON(pKey(id), list);
  post({ kind: "log", sessionId: id });
}

/** Records a moderator event (notes, overrides, start/reset). */
export function logModerator(sessionId: string, type: string, detail?: Record<string, unknown>): void {
  const list = readJSON<LogEvent[]>(mKey(sessionId), []);
  list.push({ t: Date.now(), source: "moderator", type, detail });
  writeJSON(mKey(sessionId), list);
  post({ kind: "log", sessionId });
}

export function readLog(sessionId: string): LogEvent[] {
  return [...readJSON<LogEvent[]>(pKey(sessionId), []), ...readJSON<LogEvent[]>(mKey(sessionId), [])].sort(
    (a, b) => a.t - b.t
  );
}

export function rememberSession(s: Session): void {
  const list = readJSON<Session[]>(SESSIONS_KEY, []);
  if (!list.some((x) => x.id === s.id)) list.push(s);
  writeJSON(SESSIONS_KEY, list);
}

export function allSessions(): Session[] {
  return typeof window === "undefined" ? [] : readJSON<Session[]>(SESSIONS_KEY, []);
}

/** Live log for one session; re-reads when either window logs something. */
export function useLog(sessionId: string | null): LogEvent[] {
  const [events, setEvents] = useState<LogEvent[]>([]);
  useEffect(() => {
    if (!sessionId) {
      setEvents([]);
      return;
    }
    const refresh = () => setEvents(readLog(sessionId));
    refresh();
    const b = bus();
    const onMsg = (e: MessageEvent<Message>) => {
      if (e.data?.kind === "log" && e.data.sessionId === sessionId) refresh();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === pKey(sessionId) || e.key === mKey(sessionId)) refresh();
    };
    const onLocal = (e: Event) => {
      const d = (e as CustomEvent<Message>).detail;
      if (d?.kind === "log" && d.sessionId === sessionId) refresh();
    };
    b?.addEventListener("message", onMsg);
    window.addEventListener("storage", onStorage);
    window.addEventListener(LOCAL_EVENT, onLocal);
    return () => {
      b?.removeEventListener("message", onMsg);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(LOCAL_EVENT, onLocal);
    };
  }, [sessionId]);
  return events;
}

/* ------------------------------------------------------------------ *
 * Summary and export
 * ------------------------------------------------------------------ */

export interface Summary {
  timeOnTaskSeconds: number | null;
  outcome: string;
  /** Task 4: seconds in the queue before leaving (null if they didn't). */
  gaveUpAfterSeconds: number | null;
  filterChanges: number;
  seatChanges: number;
  errorCount: number;
}

const SEAT_CHANGE_TYPES = new Set(["seat_select", "seat_deselect", "swap", "recovery_select", "remove_from_cart"]);
const ERROR_TYPES = new Set(["error"]);

export function summarise(events: LogEvent[], now = Date.now()): Summary {
  const start = events.find((e) => e.type === "task_start");
  const end = [...events].reverse().find((e) => e.type === "task_end");
  return {
    timeOnTaskSeconds: start ? Math.round(((end?.t ?? now) - start.t) / 100) / 10 : null,
    outcome: end ? String(end.detail?.outcome ?? "finished") : start ? "in progress" : "not started",
    gaveUpAfterSeconds: (() => {
      const g = events.find((e) => e.type === "gave_up");
      return g && start ? Math.round((g.t - start.t) / 100) / 10 : null;
    })(),
    filterChanges: events.filter((e) => e.type === "filter_change").length,
    seatChanges: events.filter((e) => SEAT_CHANGE_TYPES.has(e.type)).length,
    errorCount: events.filter((e) => ERROR_TYPES.has(e.type)).length,
  };
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function fileBase(s: Session) {
  return `session_${s.participantId || "anon"}_${s.task}_${new Date(s.createdAt).toISOString().slice(0, 19).replace(/[:T]/g, "-")}`;
}

export function exportJSON(s: Session): void {
  const events = readLog(s.id);
  const start = events.find((e) => e.type === "task_start")?.t ?? s.createdAt;
  download(
    `${fileBase(s)}.json`,
    JSON.stringify(
      {
        session: { ...s, taskName: TASK_NAMES[s.task] },
        settings: settingsFor(readHarness(), s.task),
        summary: summarise(events),
        events: events.map((e) => ({ ...e, time: new Date(e.t).toISOString(), elapsedSeconds: (e.t - start) / 1000 })),
      },
      null,
      2
    ),
    "application/json"
  );
}

const csvCell = (v: unknown) => {
  const s = v === undefined || v === null ? "" : typeof v === "string" ? v : JSON.stringify(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function exportCSV(s: Session): void {
  const events = readLog(s.id);
  const start = events.find((e) => e.type === "task_start")?.t ?? s.createdAt;
  const sum = summarise(events);
  const lines = [
    "summary,value",
    `participant,${csvCell(s.participantId)}`,
    `task,${csvCell(TASK_NAMES[s.task])}`,
    `time_on_task_s,${sum.timeOnTaskSeconds ?? ""}`,
    `outcome,${csvCell(sum.outcome)}`,
    `gave_up_after_s,${sum.gaveUpAfterSeconds ?? ""}`,
    `filter_changes,${sum.filterChanges}`,
    `seat_changes,${sum.seatChanges}`,
    `errors,${sum.errorCount}`,
    "",
    "time,elapsed_s,source,type,detail",
    ...events.map((e) =>
      [new Date(e.t).toISOString(), ((e.t - start) / 1000).toFixed(1), e.source, e.type, e.detail ?? ""].map(csvCell).join(",")
    ),
  ];
  download(`${fileBase(s)}.csv`, lines.join("\n"), "text/csv");
}
