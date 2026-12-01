/**
 * Stage 3 — picking seats and checking out.
 *
 * Two kinds of "your seats", kept deliberately separate:
 *
 *   held  — in your cart. Protected from other buyers until the checkout clock
 *           runs out. Nothing the participant does while browsing can lose them.
 *   pick  — what you are looking at. Not protected: another buyer can take it,
 *           in which case you are moved to the closest equivalent.
 *
 * That split is what makes "Change Seats" safe. The first choice is made under
 * the most pressure of the whole sale — will I get anything at all? — so once
 * seats are held, the participant can go back to the map and reconsider with
 * that question already answered. They only give up the held seats if they
 * actively swap to something they like better.
 *
 * Steps, all in the same card frame as the earlier stages:
 *   select    — map and listings. Untimed until something is held.
 *   review    — checkout. The hold clock is running.
 *   confirmed — done.
 *   expired   — the hold ran out; seats released; back to the map.
 *
 * Over all of it sits the sale itself: open, almost sold out, sold out. The
 * last seats can go while the participant browses or checks out; held seats
 * are never part of that.
 *
 * All purchases are simulated. No payment details are requested or stored.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { account, queueSim, ticketing, timing } from "../../config/prototypeConfig";
import { flagTitle, playAlert } from "../../lib/alerts";
import { formatClock } from "../../lib/formatTime";
import {
  closestAlternative,
  accessibleAvailableCount,
  generalAvailableCount,
  generalInPlayCount,
  makeStandardSeats,
  holdSeats,
  marketTick,
  markSeatsSold,
  orderTotals,
  releaseSeats,
  sectionById,
  seatRows,
  allSections,
  seatLayout,
  seatsForSection,
  sellOutArena,
  type Listing,
  type Seat,
} from "../../lib/seatMapModel";
import { applyPrefs, type TicketPrefs } from "../../lib/preferences";
import { HARNESS_CMD_EVENT, logEvent, useSettings, type HarnessCommand } from "../../lib/harness";
import { FriendMessage, SeatTakenDialog } from "../harness/HarnessDialogs";
import { useCountdown } from "../../lib/useCountdown";
import StatusCard from "../StatusCard";
import ArenaMap from "../tickets/ArenaMap";
import ListingSidebar from "../tickets/ListingSidebar";
import RatingChip from "../tickets/RatingChip";
import SeatLegend from "../tickets/SeatLegend";
import RatingKey from "../tickets/RatingKey";
import SaleNotice, { type SaleState } from "../tickets/SaleNotice";
import SellOutClock from "../tickets/SellOutClock";

// "confirm" only appears when the test harness adds an extra checkout step.
type Step = "select" | "review" | "confirm" | "confirmed" | "expired";

interface TicketsViewProps {
  /** The moderator's speed setting, so every clock here obeys it too. */
  speed: number;
  /** Saved while waiting; quantity and sort live here too. */
  prefs: TicketPrefs;
  onPrefs: (prefs: TicketPrefs) => void;
  onRestart: () => void;
  onOpenHelp: () => void;
  /** Sound alerts are on: beep when the sale nearly sells out and sells out. */
  alertsOn: boolean;
}

/** The moderator panel fires this to sell the sale out on the spot. */
export const SELL_OUT_EVENT = "presale:sellout";

/** How far back the sell-out estimate looks when measuring the sales rate. */
const SELLOUT_WINDOW = 40;

/** Seats in map order: section, then row, then seat number. */
function sortSeats(seats: Seat[]): Seat[] {
  return [...seats].sort(
    (a, b) => a.sectionId.localeCompare(b.sectionId) || a.rowIndex - b.rowIndex || a.number - b.number
  );
}

/**
 * Where a set of seats is, as two short lines. Seats are picked one at a time,
 * so they need not share a row or even a section: one row reads as before
 * ("Sec 101 • Row C" / "Seats 4, 5"); anything else lists each seat.
 */
function seatPlace(seats: Seat[]): { place: string; which: string } {
  const sorted = sortSeats(seats);
  const first = sorted[0];
  const s = sorted.length > 1 ? "s" : "";
  if (!first) return { place: "", which: "" };
  const oneSection = sorted.every((x) => x.sectionId === first.sectionId);
  const oneRow = oneSection && sorted.every((x) => x.row === first.row);
  if (oneRow) return { place: `Sec ${first.sectionId} • Row ${first.row}`, which: `Seat${s} ${sorted.map((x) => x.number).join(", ")}` };
  if (oneSection)
    return { place: `Sec ${first.sectionId}`, which: sorted.map((x) => `Row ${x.row} Seat ${x.number}`).join(" · ") };
  return {
    place: `${new Set(sorted.map((x) => x.sectionId)).size} sections`,
    which: sorted.map((x) => `Sec ${x.sectionId} Row ${x.row} Seat ${x.number}`).join(" · "),
  };
}

function seatsLabel(seats: Seat[]) {
  const { place, which } = seatPlace(seats);
  return `${place} • ${which}`;
}

/** Checkout's accessibility line: which held seats are wheelchair spaces, or that none are. */
function accessLine(seats: Seat[]): string {
  const ada = seats.filter((x) => x.ada);
  const companions = seats.filter((x) => !x.ada);
  if (!ada.length) return "Not wheelchair accessible";
  // Every seat a wheelchair space: no need to list them.
  if (!companions.length) return "Wheelchair accessible";
  const nums = (xs: Seat[]) => `Seat${xs.length > 1 ? "s" : ""} ${xs.map((x) => x.number).join(", ")}`;
  return `Wheelchair: ${nums(ada)} · Companion: ${nums(companions)}`;
}

export default function TicketsView({ speed, prefs, onPrefs, onRestart, onOpenHelp, alertsOn }: TicketsViewProps) {
  const [step, setStep] = useState<Step>("select");
  const quantity = prefs.quantity;
  // Where the map is zoomed, and separately whether the list is narrowed to
  // one section. Looking at seats (picking a listing, clicking a seat, being
  // moved after a seat was taken, going back to change seats) zooms the map
  // but leaves the list alone; only clicking a section on the map narrows it.
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [listSection, setListSection] = useState<string | null>(null);
  // The listing under the pointer in the sidebar, pointed out on the map.
  const [hoverListing, setHoverListing] = useState<Listing | null>(null);
  const hoverIds = useMemo(() => new Set(hoverListing?.seats.map((s) => s.id) ?? []), [hoverListing]);
  const focusMap = (id: string | null, via?: "section" | "seat") => {
    setSectionId(id);
    if (via === "section") setListSection(id);
    // Zooming out, or picking seats outside the narrowed section, drops it.
    else if (id === null || id !== listSection) setListSection(null);
  };
  const [pick, setPick] = useState<Seat[]>([]);
  const [held, setHeld] = useState<Seat[]>([]);
  const [activeListingId, setActiveListingId] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [orderNumber, setOrderNumber] = useState("");
  // Latest market-based sell-out estimate. A ref, not state: SellOutClock
  // reads it on its own schedule, so updating it never re-renders the shop.
  const sellOutRef = useRef<number | null>(null);
  const readSellOut = useCallback(() => sellOutRef.current, []);

  const [sale, setSale] = useState<SaleState>("open");
  /** The sale state the participant last dismissed; a new state shows again. */
  const [dismissed, setDismissed] = useState<SaleState>("open");

  /** Set when another buyer takes the pick, with what it was replaced by. */
  const [lost, setLost] = useState<{ seats: Seat[]; alternative: Listing | null; offer?: boolean } | null>(null);

  /*
   * Test-harness behaviour (lib/harness). Outside a test session these are the
   * defaults, which reproduce the normal behaviour exactly: seats are taken
   * only by the market, shown as the inline banner, the pick moves to the
   * closest equivalent, the hold is on, and checkout is one step.
   */
  const settings = useSettings();
  const st = settings.seatTaken;
  const ch = settings.change;
  const [takenDialog, setTakenDialog] = useState<{ alternative: Listing | null } | null>(null);
  const [friendMsg, setFriendMsg] = useState(false);
  const friendShown = useRef(false);
  const [priceChange, setPriceChange] = useState<{ from: number; to: number } | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const errorArmed = useRef(false);
  const frictionErrorUsed = useRef(false);
  const takeFired = useRef(false);
  const takeArmed = useRef(false);

  const hold = useCountdown(st.holdSeconds, speed);

  const pickIds = useMemo(() => new Set(pick.map((s) => s.id)), [pick]);
  const heldIds = useMemo(() => new Set(held.map((s) => s.id)), [held]);
  const comparing = step === "select" && held.length > 0;

  // Read inside the market interval, which is created once.
  // With a scripted "seat taken" trigger, the market leaves the pick alone so
  // the moment is controlled.
  const protectPick = st.trigger !== "natural";
  const live = useRef({ step, pick, held, sectionId, quantity, speed, prefs, sale, alertsOn, protectPick });
  live.current = { step, pick, held, sectionId, quantity, speed, prefs, sale, alertsOn, protectPick };

  const announce = useCallback((next: SaleState) => {
    setSale(next);
    if (!live.current.alertsOn) return;
    playAlert(next === "soldOut" ? "soldOut" : "almostSoldOut");
    flagTitle(next === "soldOut" ? "Sold out" : "Almost sold out");
  }, []);

  /**
   * The last seat is gone — or the moderator said so. Everything not in the
   * participant's cart is bought, the pick goes with it (no "your seats were
   * taken" on top of "sold out": one message, not two), and the market stops.
   */
  const sellOut = useCallback(() => {
    if (live.current.sale === "soldOut") return;
    live.current.sale = "soldOut";
    sellOutArena(new Set(live.current.held.map((x) => x.id)));
    setPick([]);
    setActiveListingId(null);
    setLost(null);
    setVersion((v) => v + 1);
    announce("soldOut");
  }, [announce]);

  useEffect(() => {
    window.addEventListener(SELL_OUT_EVENT, sellOut);
    return () => window.removeEventListener(SELL_OUT_EVENT, sellOut);
  }, [sellOut]);

  /*
   * The market. Other buyers add seats to carts, buy them, and give them up
   * while the participant browses, on the same speed-adjusted clock as
   * everything else. Held seats are never touched; the pick is fair game.
   */
  useEffect(() => {
    let last = Date.now();
    let banked = 0;
    let simTime = 0;
    let tick = 0;
    const history: { t: number; available: number }[] = [];

    const id = window.setInterval(() => {
      const now = Date.now();
      const s = live.current;
      const delta = ((now - last) / 1000) * s.speed;
      last = now;
      simTime += delta;
      banked += delta;

      if (s.step === "confirmed" || s.sale === "soldOut") return;
      if (banked < ticketing.market.tickSeconds) return;
      banked = 0;
      tick++;

      const picked = s.step === "select" && !s.protectPick ? new Set(s.pick.map((x) => x.id)) : new Set<string>();
      const protectedIds = new Set([...s.held, ...(s.protectPick ? s.pick : [])].map((x) => x.id));
      marketTick(tick, s.sectionId, picked, protectedIds);

      // Seats still in play. Seats in other buyers' carts count — carts lapse
      // and those seats come back — and so does the participant's own pick:
      // they are looking at it, so the sale is not over. Judged on general
      // seating: wheelchair spaces stay bookable after a sell-out.
      const forSale = generalInPlayCount(new Set(s.held.map((x) => x.id)));
      if (forSale <= 0) {
        sellOut();
        return;
      }
      if (s.sale === "open" && forSale <= ticketing.almostSoldOutSeats) {
        live.current.sale = "almost";
        announce("almost");
      }

      // Sell-out estimate: the seats still in play (on sale, or in someone
      // else's cart: the same count that decides when the sale is sold out),
      // divided by how fast that count has fallen lately. Measuring seats on
      // sale alone ran out far too early: seats go into carts much faster
      // than they sell, and lapsed carts put some back. Recalculated every
      // tick, so it moves with the market rather than counting down evenly.
      const available = forSale;
      history.push({ t: simTime, available });
      while (history.length > 1 && simTime - history[0].t > SELLOUT_WINDOW) history.shift();
      const oldest = history[0];
      const rate = oldest && simTime > oldest.t ? (oldest.available - available) / (simTime - oldest.t) : 0;
      sellOutRef.current = rate > 0 ? available / rate : null;

      // Someone else took the pick: move straight onto the closest equivalent —
      // same section if it still seats the group, otherwise the same rating at
      // the nearest price, wherever that is — and say so.
      if (s.step === "select" && s.pick.some((x) => x.status !== "available")) {
        reactToTakenRef.current(s.pick, "market");
      }

      setVersion((v) => v + 1);
    }, timing.tickMs);

    return () => window.clearInterval(id);
  }, [announce, sellOut]);

  // The hold ran out — in checkout or while comparing. Give the seats back.
  useEffect(() => {
    if (hold.expired && held.length) {
      // After a sell-out there is no sale to give them back to.
      if (live.current.sale === "soldOut") markSeatsSold(held);
      else releaseSeats(held);
      setHeld([]);
      setPick([]);
      setStep("expired");
    }
  }, [hold.expired, held]);

  /**
   * The pick is gone (another buyer, or a scripted trigger). How it is told
   * and what help is offered come from the harness settings; the defaults are
   * the normal behaviour — move to the closest equivalent, inline banner.
   */
  const reactToTaken = (pickSeats: Seat[], trigger: string) => {
    const s = live.current;
    const taken = pickSeats.filter((x) => x.status !== "available");
    // Equivalent means equivalent to what they asked for: an ADA pick is only
    // ever replaced with ADA seats, a budget is respected, and so on.
    const alternative =
      st.recovery === "none" ? null : closestAlternative(pickSeats, s.quantity, (l) => applyPrefs([l], s.prefs).length > 0);
    logEvent("seat_taken", {
      trigger,
      seats: taken.map((x) => x.id),
      notify: st.notify,
      recovery: st.recovery,
      alternative: alternative ? `${alternative.sectionId} row ${alternative.row}` : null,
    });
    if (st.recovery === "autoMove" && alternative) {
      // Moved onto seats without a click: the same task-3 rule as choose().
      if (concealRef.current && alternative.seats.some((x) => x.ada)) makeStandardSeats(alternative.seats);
      setPick(alternative.seats);
      setSectionId(alternative.sectionId);
      setActiveListingId(alternative.id);
      logEvent("recovery_auto_move", { seats: alternative.seats.map((x) => x.id) });
    } else {
      setPick([]);
      setActiveListingId(null);
    }
    if (st.notify === "banner") setLost({ seats: taken, alternative, offer: st.recovery === "suggest" });
    else if (st.notify === "modal") setTakenDialog({ alternative });
    else setLost(null);
  };
  const reactToTakenRef = useRef(reactToTaken);
  reactToTakenRef.current = reactToTaken;

  /** Scripted "seat taken": another buyer gets the pick right now. */
  const takePickNow = (trigger: string) => {
    const s = live.current;
    if (s.step !== "select" || !s.pick.length) {
      // Nothing being viewed: take the next pick instead.
      takeArmed.current = true;
      logEvent("seat_take_armed", { trigger });
      return;
    }
    takeFired.current = true;
    takeArmed.current = false;
    const seats = s.pick;
    markSeatsSold(seats);
    setVersion((v) => v + 1);
    reactToTaken(seats, trigger);
  };
  const takeRef = useRef(takePickNow);
  takeRef.current = takePickNow;

  // "After N seconds": N seconds after the current pick was made. Fires once.
  // A trigger armed from the admin panel fires shortly after the next pick.
  const pickKey = pick.map((x) => x.id).join("|");
  useEffect(() => {
    if (step !== "select" || !pickKey) return;
    let delay: number | null = null;
    if (takeArmed.current) delay = 1500;
    else if (st.trigger === "afterSeconds" && !takeFired.current) delay = (st.afterSeconds * 1000) / Math.max(0.1, speed);
    if (delay === null) return;
    const id = window.setTimeout(() => takeRef.current(takeArmed.current ? "manual" : "afterSeconds"), delay);
    return () => window.clearTimeout(id);
  }, [pickKey, step, st.trigger, st.afterSeconds, speed]);

  /*
   * Task 3: until the friend's message arrives, wheelchair spaces are shown as
   * ordinary seats, and any the participant picks become ordinary seats (see
   * choose). Otherwise picking one by chance would make the requested change
   * unnecessary. Not done if they turn on the accessible filter themselves:
   * that is a deliberate choice, not an accident.
   */
  const concealAda = ch.interruption !== "off" && !friendShown.current && !prefs.adaOnly;
  const concealRef = useRef(concealAda);
  concealRef.current = concealAda;

  // Task 3's scripted interruption: a message from the friend on first reaching checkout.
  const showFriend = (trigger: string) => {
    friendShown.current = true;
    setFriendMsg(true);
    logEvent("interruption_shown", { trigger });
  };
  useEffect(() => {
    if (step === "review" && ch.interruption === "onCheckout" && !friendShown.current) showFriend("onCheckout");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, ch.interruption]);

  // One injected validation error per session in the "validation error" condition.
  useEffect(() => {
    if (ch.friction === "validationError" && !frictionErrorUsed.current) errorArmed.current = true;
  }, [ch.friction]);

  // Manual overrides from the admin panel.
  const holdRef = useRef(hold);
  holdRef.current = hold;
  const showFriendRef = useRef(showFriend);
  showFriendRef.current = showFriend;
  useEffect(() => {
    const onCmd = (e: Event) => {
      const cmd = (e as CustomEvent<HarnessCommand>).detail;
      if (cmd === "takeSeat") takeRef.current("manual");
      else if (cmd === "endHold") {
        if (live.current.held.length) {
          logEvent("hold_ended_early");
          holdRef.current.expire();
        }
      } else if (cmd === "triggerError") {
        errorArmed.current = true;
        logEvent("error_armed");
      } else if (cmd === "interrupt") showFriendRef.current("manual");
    };
    window.addEventListener(HARNESS_CMD_EVENT, onCmd);
    return () => window.removeEventListener(HARNESS_CMD_EVENT, onCmd);
  }, []);

  // Which screen the participant is on, for the admin's live panel.
  useEffect(() => {
    logEvent("screen", { screen: step === "select" ? "seats" : step === "review" ? "checkout" : step });
    if (step === "expired") logEvent("hold_expired");
  }, [step]);

  /* ---------------------------------------------------------------- */

  const choose = (seats: Seat[], listingId: string | null) => {
    if (seats.length) {
      const pickedAda = seats.some((x) => x.ada);
      // Task 3, before the friend's message: a wheelchair space picked by
      // chance becomes an ordinary seat, so the change the message asks for
      // is still needed. Seats were already shown as ordinary (concealAda), so
      // nothing on screen changes. Logged for the moderator only.
      const concealed = concealAda && pickedAda;
      if (concealed) {
        makeStandardSeats(seats);
        setVersion((v) => v + 1);
      }
      logEvent("seat_select", {
        seats: seats.map((x) => x.id),
        section: seats[0].sectionId,
        row: seats[0].row,
        price: seats[0].price,
        ada: pickedAda && !concealed,
        ...(concealed ? { adaConcealed: true } : {}),
        via: listingId ? "listing" : "map",
      });
    } else if (live.current.pick.length) {
      logEvent("seat_deselect", { seats: live.current.pick.map((x) => x.id) });
    }
    setPick(seats);
    setActiveListingId(listingId);
    setLost(null);
  };

  /** "Similar seats" offered after a seat was taken. */
  const acceptSuggestion = (alternative: Listing) => {
    logEvent("recovery_select", { seats: alternative.seats.map((x) => x.id) });
    setSectionId(alternative.sectionId);
    setTakenDialog(null);
    choose(alternative.seats, alternative.id);
  };

  // A new quantity invalidates the pick: two seats chosen as a pair are not a
  // block of four.
  useEffect(() => {
    setPick([]);
    setActiveListingId(null);
    setLost(null);
  }, [quantity]);

  /**
   * A seat clicked on the map picks a whole group: it plus the free seats
   * beside it in the same row, as many as tickets. If the row hasn't room for
   * everyone, the rest are the nearest free seats, one at a time closest to
   * the seats already picked: further along the row, the row behind before
   * the row in front, and failing that the next section over. Distance is
   * measured on the map itself, so "nearest" means what it looks like; a
   * seat in another section counts as a couple of seats further away, so the
   * group stays in one section when it can. Wheelchair spaces only join a
   * group that started on one (and the other way round).
   */
  const pickBlock = (seat: Seat) => {
    const rows = seatRows(seat.sectionId);
    const row = rows[seat.rowIndex] ?? [];
    const i = row.findIndex((s) => s.id === seat.id);
    const free = (s: Seat | undefined) => !!s && s.status === "available" && s.ada === seat.ada;
    if (i < 0 || row[i].status !== "available") return;
    const run = [row[i]];
    for (let j = i + 1; run.length < quantity && free(row[j]); j++) run.push(row[j]);
    for (let j = i - 1; run.length < quantity && free(row[j]); j--) run.unshift(row[j]);

    if (run.length < quantity) {
      // Where each seat sits on the map (seat layouts share their section's
      // seat order), and the clicked section's seat pitch.
      const spots = new Map<string, { x: number; y: number }>();
      const place = (sectionId: string) => {
        const pts = seatLayout(sectionId).points;
        seatsForSection(sectionId).forEach((x, k) => pts[k] && spots.set(x.id, pts[k]));
      };
      place(seat.sectionId);
      const where = (x: Seat) => spots.get(x.id);
      const pitch = Math.max(0.5, seatLayout(seat.sectionId).r * 2.8);
      const origin = where(seat);
      // Close enough to count as the same group: about a dozen seats away.
      const reach = pitch * 12;
      const taken = new Set(run.map((x) => x.id));
      const pool: { seat: Seat; at: { x: number; y: number } }[] = [];
      for (const sec of allSections()) {
        if (sec.offSale) continue;
        if (Math.hypot(sec.label.x - (origin?.x ?? 0), sec.label.y - (origin?.y ?? 0)) > reach + 120) continue;
        if (sec.id !== seat.sectionId) place(sec.id);
        for (const x of seatsForSection(sec.id)) {
          if (!free(x) || taken.has(x.id)) continue;
          const at = where(x);
          if (at && origin && Math.hypot(at.x - origin.x, at.y - origin.y) <= reach) pool.push({ seat: x, at });
        }
      }
      while (run.length < quantity && pool.length) {
        let best = 0;
        let bestScore = Infinity;
        pool.forEach((c, k) => {
          for (const p of run) {
            const pa = where(p);
            if (!pa) continue;
            let score = Math.hypot(c.at.x - pa.x, c.at.y - pa.y) / pitch;
            if (c.seat.sectionId !== seat.sectionId) score += 2;
            // Behind beats in front, within the clicked section.
            else if (c.seat.rowIndex < p.rowIndex) score += 0.5;
            if (score < bestScore) {
              bestScore = score;
              best = k;
            }
          }
        });
        run.push(pool.splice(best, 1)[0].seat);
      }
    }
    if (run.length === quantity) {
      logEvent("seat_group_pick", {
        section: seat.sectionId,
        together: new Set(run.map((x) => `${x.sectionId}/${x.rowIndex}`)).size === 1,
        sections: new Set(run.map((x) => x.sectionId)).size,
      });
      choose(run, null);
    }
  };

  const pickListing = (listing: Listing) => {
    setSectionId(listing.sectionId);
    choose(listing.seats, listing.id);
  };

  /** Into the cart. If seats are already held this is a swap: the old ones go
      back on sale and the clock carries on — swapping does not buy more time. */
  const addToCart = () => {
    if (pick.length !== quantity) return;
    if (st.trigger === "onAddToCart" && !takeFired.current && pick.length) {
      takePickNow("onAddToCart");
      return;
    }
    const totals = { from: held.length ? orderTotals(held).total : null, to: orderTotals(pick).total };
    logEvent(held.length ? "swap" : "add_to_cart", {
      from: held.map((x) => x.id),
      seats: pick.map((x) => x.id),
      total: totals.to,
      previousTotal: totals.from,
      ada: pick.some((x) => x.ada),
    });
    if (held.length) {
      releaseSeats(held);
      setPriceChange(totals.from !== null ? { from: totals.from, to: totals.to } : null);
      // Normally swapping does not buy more time; the harness can reset it.
      if (ch.timerResetsOnChange) {
        hold.reset();
        if (st.holdTimer) hold.start();
      }
    } else {
      hold.reset();
      // With the hold timer switched off, the clock never starts.
      if (st.holdTimer) hold.start();
    }
    holdSeats(pick);
    setHeld(pick);
    setPick([]);
    setActiveListingId(null);
    setLost(null);
    setVersion((v) => v + 1);
    setStep("review");
  };

  /** Back to the map with the seats still held and the clock still running. */
  const changeSeats = () => {
    logEvent("change_seats");
    setSectionId(held[0]?.sectionId ?? null);
    setStep("select");
  };

  const backToCheckout = () => {
    logEvent("back_to_checkout");
    choose([], null);
    setStep("review");
  };

  /** "Swap only via the map": give the cart up and pick again. */
  const removeFromCart = () => {
    logEvent("remove_from_cart", { seats: held.map((x) => x.id) });
    releaseSeats(held);
    setSectionId(held[0]?.sectionId ?? null);
    setHeld([]);
    setPriceChange(null);
    hold.reset();
    setVersion((v) => v + 1);
    setStep("select");
  };

  const placeOrder = () => {
    logEvent("checkout_step", { step: step === "confirm" ? "confirm_purchase" : "place_order" });
    setCheckoutError(null);
    if (errorArmed.current) {
      errorArmed.current = false;
      frictionErrorUsed.current = true;
      const message = "We couldn't verify your payment method. Please check your details and try again.";
      setCheckoutError(message);
      logEvent("error", { kind: "validation", message });
      return;
    }
    if (ch.friction === "extraStep" && step === "review") {
      setStep("confirm");
      return;
    }
    hold.stop();
    logEvent("checkout_complete", {
      seats: held.map((x) => x.id),
      total: orderTotals(held).total,
      ada: held.some((x) => x.ada),
    });
    markSeatsSold(held);
    setVersion((v) => v + 1);
    // Deterministic per seat set, so recordings of the same choice match.
    const code = held.map((s) => s.id).join("|");
    let h = 0;
    for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) >>> 0;
    setOrderNumber(`${String(h % 100000).padStart(5, "0")}-${queueSim.queueId.slice(0, 4)}`);
    setStep("confirmed");
  };

  const backToMap = () => {
    hold.reset();
    choose([], null);
    setStep("select");
  };

  const heldSection = held[0] ? sectionById(held[0].sectionId) : undefined;
  const heldTotals = orderTotals(held);
  const pickTotals = orderTotals(pick);
  const urgent = hold.remaining <= 30;

  const dialogs = (
    <>
      {takenDialog && (
        <SeatTakenDialog
          message={st.message}
          alternative={
            st.recovery === "suggest" && takenDialog.alternative
              ? `Sec ${takenDialog.alternative.sectionId} • Row ${takenDialog.alternative.row}`
              : null
          }
          onAccept={() => takenDialog.alternative && acceptSuggestion(takenDialog.alternative)}
          onClose={() => {
            logEvent("notice_dismissed", { kind: "seat_taken_modal" });
            setTakenDialog(null);
          }}
        />
      )}
      {friendMsg && (
        <FriendMessage
          sender={ch.interruptionSender}
          message={ch.interruptionMessage}
          onClose={() => {
            logEvent("interruption_dismissed");
            setFriendMsg(false);
          }}
        />
      )}
    </>
  );

  const notice =
    sale !== dismissed ? (
      <SaleNotice
        state={sale}
        seatsLeft={generalAvailableCount()}
        accessibleLeft={accessibleAvailableCount() > 0}
        holding={held.length > 0}
        onDismiss={() => setDismissed(sale)}
      />
    ) : null;

  /* ---------------------------------------------------------------- */

  if (step === "confirmed") {
    return (
      <StatusCard title="You Got Tickets" footNote="Simulation only — no payment was taken." onOpenHelp={onOpenHelp}>
        {dialogs}
        <div className="done">
          <span className="done__check" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="26" height="26" focusable="false">
              <path d="M4 12.5l5.2 5.2L20 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <p className="done__lead">{held.length ? seatsLabel(held) : ""}</p>
          <p className="done__sub">
            Order {orderNumber} · ${heldTotals.total} total
          </p>
          <button type="button" className="btn" onClick={onRestart}>
            Start Task Over
          </button>
        </div>
      </StatusCard>
    );
  }

  if (step === "expired" && sale === "soldOut") {
    return (
      <StatusCard title="Sold Out" footNote={`QUEUE ID: ${queueSim.queueId}`} onOpenHelp={onOpenHelp}>
        <div className="done">
          {/* Two plain statements: what happened to their seats, then why there
              are no others. */}
          <div className="done__formal">
            <p className="done__formal-main">Your {formatClock(st.holdSeconds)} seat hold has expired.</p>
            <p className="done__formal-sub">All remaining seats for this event have been sold.</p>
          </div>
          <button type="button" className="btn" onClick={onRestart}>
            Start Task Over
          </button>
        </div>
      </StatusCard>
    );
  }

  if (step === "expired") {
    return (
      <StatusCard title="Your Hold Expired" footNote={`QUEUE ID: ${queueSim.queueId}`} onOpenHelp={onOpenHelp}>
        {dialogs}
        <div className="done">
          <p className="done__lead">
            Your seats were released after {formatClock(st.holdSeconds)}. You can pick
            again — you&apos;re still at the front.
          </p>
          <button type="button" className="btn" onClick={backToMap}>
            Back To Seats
          </button>
        </div>
      </StatusCard>
    );
  }

  // Hold clock, unless the harness has switched the hold timer off.
  // A small pill in the card's top-left corner: present, not shouting.
  const holdClock = st.holdTimer ? (
    <div className={`co__hold ${urgent ? "is-urgent" : ""}`} role="timer" aria-live="off" aria-label="Your seats are held for">
      <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true" focusable="false">
        <circle cx="10" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M10 7.5V11l2.4 1.6M8 2.5h4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className="co__holdlabel">Seats held</span>
      <span className="co__holdvalue">{formatClock(hold.remaining)}</span>
    </div>
  ) : null;

  /*
   * In checkout the sale's news (almost sold out / sold out) doesn't interrupt:
   * the participant's seats are held, so it only matters if they're thinking
   * of switching. It appears as a note on Change Seats (or Remove Tickets)
   * when they hover or focus it.
   */
  const seatsLeft = generalAvailableCount();
  const saleTip =
    sale !== "almost" ? null : (
      <div className="saletip is-almost" role="tooltip" id="sale-tip">
        <strong className="saletip__title">Almost sold out</strong>
        <span className="saletip__text">
          Only {seatsLeft} seat{seatsLeft === 1 ? "" : "s"} left.{" "}
          {ch.swapFrom === "cart" ? "Your seats stay held while you look." : "If you remove yours, they go back on sale."}
        </span>
      </div>
    );

  // Sold out: nothing to switch to, so the option is greyed out with the reason.
  const changeOption =
    sale === "soldOut" ? (
      // Greyed out; the reason is a tooltip while hovered (or keyboard-focused),
      // not a line of text. aria-disabled rather than disabled, so it can still
      // be focused from the keyboard.
      <div className={`co__change is-off ${ch.swapFrom === "cart" ? "co__back" : ""}`}>
        <span className="co__tipwrap">
          <button
            type="button"
            className={ch.swapFrom === "cart" ? "co__backbtn" : "co__link"}
            aria-disabled="true"
            aria-describedby="soldout-tip"
          >
            {ch.swapFrom === "cart" && (
              <svg className="co__backicon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
                <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
            {ch.swapFrom === "cart" ? "Change seats" : "Remove tickets"}
          </button>
          <div className="saletip" role="tooltip" id="soldout-tip">
            <strong className="saletip__title">Sold out</strong>
            <span className="saletip__text">There are no other seats to switch to.</span>
          </div>
        </span>
      </div>
    ) : ch.swapFrom === "cart" ? (
      // A back button at the top of checkout: changing seats is going back to the map.
      <div className="co__change co__back">
        <span className="co__tipwrap">
          <button type="button" className="co__backbtn" onClick={changeSeats} aria-describedby={saleTip ? "sale-tip" : undefined}>
            <svg className="co__backicon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
            <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
            Change seats
          </button>
          {saleTip}
        </span>
        {/* The reassurance belongs to Change seats, so it sits under it. */}
        <span className="co__reassure">Your seats stay held while you look.</span>
      </div>
    ) : (
      <div className="co__change">
        <span className="co__tipwrap">
          <button type="button" className="co__link" onClick={removeFromCart} aria-describedby={saleTip ? "sale-tip" : undefined}>
            Remove tickets
          </button>
          {saleTip}
        </span>
      </div>
    );

  // Checkout pieces, shared by the checkout and the (optional) confirm step.
  const seatsSection = (
    <section className="co__section" aria-labelledby="co-seats">
      <h2 className="co__heading" id="co-seats">
        Your Seats
      </h2>
      {/* Seat details on the left, rating under them; Change seats bottom-right. */}
      <div className="co__seats">
        <div className="co__where">
          <p className="co__place">{seatPlace(held).place}</p>
          <p className="co__which">
            {seatPlace(held).which} · {held.length} {held.length === 1 ? "ticket" : "tickets"}
          </p>
          {heldSection && (
            <div className="co__rating">
              <RatingChip rating={heldSection.rating} withWord />
              {/* Just the icon beside the rating; which seats are wheelchair
                  spaces is in its tooltip and spoken label. */}
              {held.some((x) => x.ada) && (
                <span className="co__ada" role="img" aria-label={accessLine(held)} title={accessLine(held)}>
                  ♿
                </span>
              )}
            </div>
          )}
        </div>
        {step === "review" && ch.swapFrom !== "cart" && changeOption}
      </div>
    </section>
  );

  const summarySection = (
    <section className="co__section" aria-labelledby="co-summary">
      <h2 className="co__heading" id="co-summary">
        Order Summary
      </h2>
      <dl className="co__lines">
        <div className="co__line">
          <dt>
            {held.every((x) => x.price === held[0]?.price)
              ? `${held.length} × $${held[0]?.price.toFixed(2)}`
              : `${held.length} tickets`}
            {heldTotals.allIn ? <span className="co__note"> incl. fees &amp; tax</span> : null}
          </dt>
          <dd>${heldTotals.allIn ? heldTotals.total : heldTotals.subtotal}</dd>
        </div>
        <div className="co__line co__line--minor">
          <dt>Fees</dt>
          <dd>${heldTotals.fees}</dd>
        </div>
        <div className="co__line co__line--minor">
          <dt>Tax</dt>
          <dd>${heldTotals.tax}</dd>
        </div>
        <div className="co__line co__line--total">
          <dt>Total</dt>
          <dd>${heldTotals.total}</dd>
        </div>
      </dl>
      {ch.priceChange === "clear" && priceChange && priceChange.from !== priceChange.to && (
        <p className="order__changed" role="status">
          Your total changed from ${priceChange.from} to ${priceChange.to} (
          {priceChange.to > priceChange.from ? "+" : "−"}${Math.abs(priceChange.to - priceChange.from)}).
        </p>
      )}
    </section>
  );

  const paymentSection = (
    <section className="co__section co__section--row" aria-labelledby="co-pay">
      <h2 className="co__heading" id="co-pay">
        Payment
      </h2>
      <p className="co__card">
        <span className="co__cardicon" aria-hidden="true" />
        Saved card ending {account.cardLast4}
      </p>
    </section>
  );

  const errorLine = checkoutError ? (
    <p className="order__error" role="alert">
      {checkoutError}
    </p>
  ) : null;

  if (step === "confirm") {
    return (
      <StatusCard title="Confirm Your Purchase" footNote="Simulation only — no payment details are collected." onOpenHelp={onOpenHelp}>
        {dialogs}
        {holdClock}
        <div className="order co">
          {seatsSection}
          {summarySection}
          {paymentSection}
          <p className="order__confirm">Please review your order. Purchases are final once confirmed.</p>
          {errorLine}
          <div className="order__actions co__actions">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                logEvent("checkout_step", { step: "back_from_confirm" });
                setStep("review");
              }}
            >
              Back
            </button>
            <button type="button" className="btn btn--big co__place-order" onClick={placeOrder}>
              Confirm Purchase · ${heldTotals.total}
            </button>
          </div>
        </div>
      </StatusCard>
    );
  }

  if (step === "review") {
    return (
      <StatusCard title="Checkout" footNote="Simulation only — no payment details are collected." onOpenHelp={onOpenHelp}>
        {dialogs}
        {/* The hold clock sits in the card's top-right corner, beside the "?";
            Change seats takes the row under the title. */}
        {holdClock && <div className="co__corner">{holdClock}</div>}
        {ch.swapFrom === "cart" && <div className="co__topbar">{changeOption}</div>}

        <div className="order co">
          {seatsSection}
          {summarySection}
          {paymentSection}
          {errorLine}
          <div className="order__actions co__actions">
            <button type="button" className="btn btn--big co__place-order" onClick={placeOrder}>
              Place Order · ${heldTotals.total}
            </button>
          </div>
        </div>
      </StatusCard>
    );
  }

  /* select — the Ticketmaster shop ----------------------------------- */

  return (
    <div className="shop" data-version={version}>
      {dialogs}
      <div className="shop__left">
        {notice}
        {comparing && held.length > 0 && (
          <div className={`kept ${urgent ? "is-urgent" : ""}`}>
            <span className="kept__text">
              <strong>Still held for you:</strong> {seatsLabel(held)} · ${heldTotals.total}
            </span>
            <span className="kept__right">
              {st.holdTimer && <span className="kept__clock">{formatClock(hold.remaining)}</span>}
              <button type="button" className="btn btn--big" onClick={backToCheckout}>
                Back To Checkout
              </button>
            </span>
          </div>
        )}

        {/* Slim row above the map: just the sell-out estimate and the "?". The
            filters live at the top of the seat list now, not in a pop-up. */}
        <div className="pills">
          {/* In the row rather than floating on the map, so neither can ever
              cover a section or a seat. The estimate shows only before anything
              is held: once seats are safe, how fast everyone else is buying is
              no longer the participant's problem, and showing it would bring
              back the pressure the hold removed. */}
          <span className="pills__end">
            {!comparing && sale !== "soldOut" && (
              <SellOutClock estimate={readSellOut} speed={speed} />
            )}
            <button type="button" className="shop__help" onClick={onOpenHelp} aria-label="What to expect">
              ?
            </button>
          </span>
        </div>

        <div className="shop__canvas">
          <ArenaMap
            quantity={quantity}
            focusId={sectionId}
            onFocus={focusMap}
            pickIds={pickIds}
            heldIds={heldIds}
            onSeatClick={pickBlock}
            hoverSectionId={hoverListing?.sectionId ?? null}
            hoverIds={hoverIds}
          />
          <RatingKey side />
          <SeatLegend showHeld={comparing} showRating={false} />
        </div>
      </div>

      <div className="shop__right">
        <ListingSidebar
          concealAda={concealAda}
          prefs={prefs}
          onPrefs={onPrefs}
          sectionFilter={listSection}
          onClearSection={() => setListSection(null)}
          activeListingId={activeListingId}
          onPick={pickListing}
          onHover={setHoverListing}
          version={version}
        />

        {/* Another buyer took the pick. Said plainly, where the participant is
            already looking, along with what they were moved to. */}
        {lost && (
          <div className="swap" role="status">
            <span className="swap__text">
              {st.message}
              {st.recovery === "none"
                ? ""
                : lost.alternative
                  ? lost.offer
                    ? ""
                    : ` Moved you to Sec ${lost.alternative.sectionId}, Row ${lost.alternative.row}.`
                  : ` Nothing similar is left for ${quantity}.`}
              {lost.offer && lost.alternative && (
                <button type="button" className="swap__offer" onClick={() => acceptSuggestion(lost.alternative!)}>
                  See similar: Sec {lost.alternative.sectionId}, Row {lost.alternative.row}
                </button>
              )}
            </span>
            <button
              type="button"
              className="swap__x"
              onClick={() => {
                logEvent("notice_dismissed", { kind: "seat_taken_banner" });
                setLost(null);
              }}
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        )}

        {/* The selection bar is always in the same place and always says what
            would happen, so the next action is never something to search for. */}
        {(pick.length > 0 || comparing || sale === "soldOut") && (
        <div className={`cartbar ${pick.length ? "has-pick" : ""}`}>
          {pick.length ? (
            <>
              {/* Two short lines instead of one long wrapping one. */}
              <span className="cartbar__what">
                <strong className="cartbar__place">{seatPlace(pick).place}</strong>
                <span className="cartbar__seats">
                  {seatPlace(pick).which}
                  {/* Seats are picked one at a time: say how many are still to choose. */}
                  {pick.length < quantity && (
                    <span className="cartbar__more">
                      {" "}
                      · Pick {quantity - pick.length} more
                    </span>
                  )}
                </span>
              </span>
              <span className="cartbar__go">
                <span className="cartbar__total">${pickTotals.total} total</span>
                <button
                  type="button"
                  className="btn btn--big"
                  onClick={addToCart}
                  disabled={pick.length !== quantity}
                  aria-label={comparing ? "Swap to these seats" : undefined}
                >
                  {comparing ? "Swap" : "Add To Cart"}
                </button>
              </span>
            </>
          ) : (
            <span className="cartbar__hint">
              {comparing
                ? "Your held seats are safe while you look."
                : accessibleAvailableCount() > 0
                  ? "General seating is sold out. Accessible seating is still available."
                  : "No seats left."}
            </span>
          )}
        </div>
        )}
      </div>
    </div>
  );
}
