/**
 * The prototype itself: one page, one clock.
 *
 * This file is only wiring — which stage is on screen, which overlay is up,
 * what gets announced, and when to beep. All timing lives in
 * config/prototypeConfig, all queue arithmetic in lib/queueModel, the arena in
 * lib/seatMapModel, and each stage renders itself.
 */

import Head from "next/head";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import Announcer from "../components/Announcer";
import NoticeOverlay from "../components/NoticeOverlay";
import WhatToExpect from "../components/WhatToExpect";
import PresaleChecklist from "../components/PresaleChecklist";
import PresaleShell from "../components/PresaleShell";
import ResearcherPanel from "../components/ResearcherPanel";
import PrefsPanel from "../components/PrefsPanel";
import SeatMapSection from "../components/SeatMapSection";
import StickyQueueBar from "../components/StickyQueueBar";
import QueueView from "../components/stages/QueueView";
import TicketsView from "../components/stages/TicketsView";
import WaitingRoomView from "../components/stages/WaitingRoomView";

import { event, notices, timing } from "../config/prototypeConfig";
import { flagTitle, playAlert } from "../lib/alerts";
import { formatClock } from "../lib/formatTime";
import { DEFAULT_PREFS, type TicketPrefs } from "../lib/preferences";
import { queueSnapshot } from "../lib/queueModel";
import { applyQueueProgress, endQueuePreview, resetArena, sellOutArena } from "../lib/seatMapModel";
import { usePresaleMachine, type Stage } from "../lib/usePresaleMachine";
import { applyFilterRule, changedFilters, logEvent, setQueueReading } from "../lib/harness";

/** Which dot on the rail is lit for each stage. */
const STEP_INDEX: Record<Stage, number> = {
  waiting: 0,
  queue: 1,
  tickets: 2,
};

interface PresaleAppProps {
  /** Test harness: open on this stage instead of the waiting room. */
  startStage?: Stage;
  /** Test harness: hide the moderator panel (the participant must not see it). */
  hideModerator?: boolean;
}

/** The whole site. `/` renders it as is; /participant renders it with test settings. */
export function PresaleApp({ startStage, hideModerator = false }: PresaleAppProps) {
  const machine = usePresaleMachine();

  // Session-scoped UI, cleared by machine.sessionKey so one reset returns both
  // the clock and the interface to their first-run state.
  const [noticesOpen, setNoticesOpen] = useState(false);
  // "Set your filters now" tooltip on the preferences panel. Shown once the
  // arrival tips are closed, so it isn't hidden behind them.
  const [filterHint, setFilterHint] = useState(true);
  const [expectOpen, setExpectOpen] = useState(false);
  const [prefs, setPrefs] = useState<TicketPrefs>(DEFAULT_PREFS);
  const [alertsOn, setAlertsOn] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  // Every filter change goes through here: the test harness may reset the
  // other filters (one of the filter-task conditions), and logs the change.
  // Outside a test session both are no-ops, so this is plain setPrefs.
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const updatePrefs = useCallback((next: TicketPrefs | ((p: TicketPrefs) => TicketPrefs)) => {
    const prev = prefsRef.current;
    const raw = typeof next === "function" ? next(prev) : next;
    const final = applyFilterRule(prev, raw);
    const changed = changedFilters(prev, final);
    if (!changed.length) return;
    prefsRef.current = final;
    setPrefs(final);
    logEvent("filter_change", {
      changed: changedFilters(prev, raw),
      ...(final !== raw ? { othersReset: changed.filter((k) => !changedFilters(prev, raw).includes(k)) } : {}),
      quantity: final.quantity,
      sort: final.sort,
      minPrice: final.minPrice,
      maxPrice: final.maxPrice,
      levels: final.levels,
      ticketTypes: final.ticketTypes,
      ada: final.adaOnly,
    });
  }, []);

  useEffect(() => {
    if (startStage) machine.goToStage(startStage);
    // Once, on mount: the harness remounts the app for every new session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nearFrontAnnounced = useRef(false);
  const endingBeeped = useRef(false);
  useEffect(() => {
    // Seats bought in the last session go back on sale for the next one.
    resetArena();
    setNoticesOpen(false);
    setExpectOpen(false);
    setPrefs(DEFAULT_PREFS);
    setAlertsOn(false);
    setAnnouncement("");
    nearFrontAnnounced.current = false;
    endingBeeped.current = false;
  }, [machine.sessionKey]);

  const { stage, stageElapsed } = machine;
  const snapshot = queueSnapshot(stage === "queue" ? stageElapsed : 0, prefs.quantity);

  // The view-only map below the queue card shows the sale as the line moves,
  // and hands over the exact starting arena when seats open. Done during
  // render (it is idempotent and cheap) so seat selection never mounts on a
  // half-updated arena.
  // Before the queue, everything on sale is still open.
  if (stage === "tickets") endQueuePreview();
  else applyQueueProgress(stage === "queue" ? snapshot.progress : 0);

  // Test harness: what the queue card shows right now (for "gave up" logging).
  setQueueReading(
    stage === "queue"
      ? {
          shownSecondsLeft: Math.round(snapshot.secondsLeft),
          shownOdds: snapshot.chance,
          peopleAhead: snapshot.peopleAhead,
          ticketsRemaining: snapshot.ticketsRemaining,
          soldOut: snapshot.soldOut,
          secondsInQueue: Math.round(stageElapsed),
          trueSecondsLeft: Math.max(0, Math.round(timing.queueSeconds - stageElapsed)),
        }
      : null
  );

  // Test harness: log when the time-left estimate jumps up by more than a minute.
  const lastShown = useRef<number | null>(null);
  const shownLeft = stage === "queue" ? Math.round(snapshot.secondsLeft) : null;
  useEffect(() => {
    const prev = lastShown.current;
    lastShown.current = shownLeft;
    if (prev !== null && shownLeft !== null && shownLeft - prev > 60) {
      logEvent("estimate_jump", { fromSeconds: prev, toSeconds: shownLeft, secondsInQueue: Math.round(stageElapsed) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownLeft]);

  // Normally inventory always outlasts the line. When the harness makes it
  // scarce, the sale can sell out while the participant is still waiting:
  // log it once, and hand over a sold-out arena if they stay to the end.
  const soldOutLogged = useRef(false);
  const queueSoldOut = stage === "queue" && snapshot.soldOut;
  useEffect(() => {
    if (queueSoldOut && !soldOutLogged.current) {
      soldOutLogged.current = true;
      logEvent("sold_out_while_waiting", { secondsInQueue: Math.round(stageElapsed) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queueSoldOut]);
  if (stage === "tickets" && soldOutLogged.current) sellOutArena(new Set());

  // The sticky bar drops in once the status card has scrolled out of view.
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardHidden, setCardHidden] = useState(false);
  useEffect(() => {
    const el = cardRef.current;
    if (!el || stage === "tickets") {
      setCardHidden(false);
      return;
    }
    const io = new IntersectionObserver(([entry]) => {
      setCardHidden(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [stage]);
  const scrollToTop = useCallback(() => window.scrollTo({ top: 0, behavior: "smooth" }), []);

  // The tips pop up on arriving in the waiting room, which is where every
  // session opens. If the countdown runs out while they are
  // still up, the room has changed underneath them, so they close rather than
  // carrying over into the queue.
  useEffect(() => {
    setNoticesOpen(stage === "waiting");
    // The filters tooltip comes with each fresh arrival in the waiting room.
    if (stage === "waiting") setFilterHint(true);
  }, [stage]);

  // Test harness: which screen the participant is on (a no-op on `/`).
  useEffect(() => {
    if (stage !== "tickets") logEvent("screen", { screen: stage });
  }, [stage]);

  // Announce stage boundaries, and nothing else per-second. See Announcer.
  useEffect(() => {
    if (stage === "waiting") setAnnouncement("You are now in the waiting room.");
    else if (stage === "queue") setAnnouncement("You are now in the queue.");
    else if (stage === "tickets") setAnnouncement("It's your turn. You reached the front of the line.");
  }, [stage]);

  // One further announcement, once, when the position becomes worth knowing.
  useEffect(() => {
    if (stage === "queue" && snapshot.progress >= 0.85 && !nearFrontAnnounced.current) {
      nearFrontAnnounced.current = true;
      setAnnouncement("You're near the front of the line.");
    }
  }, [stage, snapshot.progress]);

  /*
   * Sound alerts, for a participant who has stepped away. Three moments only:
   * the queue opens, the queue is about to end, seats are open. Each beeps
   * once, and also marks the tab title in case they are in another tab.
   */
  const alertsRef = useRef(alertsOn);
  alertsRef.current = alertsOn;
  const prevStage = useRef<Stage>(stage);
  useEffect(() => {
    const from = prevStage.current;
    prevStage.current = stage;
    if (!alertsRef.current || from === stage) return;
    if (stage === "queue") {
      playAlert("queueOpen");
      flagTitle("Queue open");
    } else if (stage === "tickets") {
      playAlert("seatsOpen");
      flagTitle("Pick your seats now");
    }
  }, [stage]);

  // "About to end" uses the true remaining time, not the displayed estimate —
  // an alert that fires early or late because the estimate wobbled is worse
  // than none.
  const trueQueueLeft = stage === "queue" ? Math.max(0, timing.queueSeconds - stageElapsed) : Infinity;
  useEffect(() => {
    if (stage !== "queue") endingBeeped.current = false;
    if (
      alertsOn &&
      stage === "queue" &&
      !endingBeeped.current &&
      trueQueueLeft <= timing.alertEndingSeconds
    ) {
      endingBeeped.current = true;
      playAlert("queueEnding");
      flagTitle("Almost your turn");
    }
  }, [alertsOn, stage, trueQueueLeft]);

  // The "?" opens "What to Expect", as on the live page. The tips only pop up
  // on arrival in the waiting room.
  const reopenNotices = useCallback(() => setExpectOpen(true), []);
  const closeExpect = useCallback(() => setExpectOpen(false), []);
  const dismissNotices = useCallback(() => setNoticesOpen(false), []);
  const restart = machine.reset;

  // The overlay hides the card's own clock, so it carries it with it.
  const overlayTimer =
    stage === "waiting"
      ? { value: formatClock(machine.stageRemaining ?? 0), label: "Until the queue opens" }
      : stage === "queue"
        ? { value: formatClock(snapshot.secondsLeft), label: "Approximate time left" }
        : null;

  // While waiting: the card stays centred and as minimal as the reference, and
  // preferences and alerts sit beside it.
  const withSidebar = (card: ReactNode) => (
    <>
      <div className="waitlayout">
        {stage === "waiting" && (
          <div className="waitlayout__left">
            <PresaleChecklist />
          </div>
        )}
        <div className="waitlayout__side">
          <PrefsPanel
            prefs={prefs}
            onPrefs={updatePrefs}
            variant="wait"
            alerts={{ on: alertsOn, onChange: setAlertsOn }}
            ticketsRemaining={snapshot.ticketsRemaining}
            hint={stage === "waiting" && !noticesOpen && filterHint}
            onHintDone={() => setFilterHint(false)}
          />
        </div>
        <div className="waitlayout__card" ref={cardRef}>
          {card}
        </div>
      </div>
      <SeatMapSection live={stage === "queue"} quantity={prefs.quantity} onOpenFaq={reopenNotices} />
    </>
  );

  const stickyStats =
    stage === "queue"
      ? [
          { value: formatClock(snapshot.secondsLeft), label: "Approx. time left" },
          { value: `${snapshot.chance}%`, label: "Ticket odds" },
        ]
      : [{ value: formatClock(machine.stageRemaining ?? 0), label: "Until the queue opens" }];

  let stageView;
  switch (stage) {
    case "waiting":
      stageView = withSidebar(
        <WaitingRoomView
          secondsLeft={machine.stageRemaining ?? 0}
          progress={Math.min(1, stageElapsed / timing.waitingRoomSeconds)}
          onOpenHelp={reopenNotices}
        />
      );
      break;
    case "queue":
      stageView = withSidebar(<QueueView snapshot={snapshot} onOpenHelp={reopenNotices} />);
      break;
    case "tickets":
      // Keyed by session so a reset clears the cart, the hold and the map state.
      stageView = (
        <TicketsView
          key={machine.sessionKey}
          speed={machine.speed}
          prefs={prefs}
          onPrefs={updatePrefs}
          onRestart={restart}
          onOpenHelp={reopenNotices}
          alertsOn={alertsOn}
        />
      );
      break;
  }

  return (
    <>
      <Head>
        <title>{`${event.title} — Presale`}</title>
      </Head>

      <PresaleShell
        currentStepIndex={STEP_INDEX[stage]}
        shop={stage === "tickets"}
        accessibleOn={prefs.adaOnly}
        onAccessible={() => updatePrefs((p) => ({ ...p, adaOnly: !p.adaOnly }))}
      >
        {stageView}
      </PresaleShell>

      {noticesOpen && (
        <NoticeOverlay notices={notices} timer={overlayTimer} onDismiss={dismissNotices} />
      )}

      {stage !== "tickets" && <StickyQueueBar shown={cardHidden} stats={stickyStats} onTop={scrollToTop} />}

      {expectOpen && <WhatToExpect onClose={closeExpect} />}

      <Announcer message={announcement} />
      {!hideModerator && <ResearcherPanel machine={machine} onReset={restart} />}
    </>
  );
}

export default function PresalePrototype() {
  return <PresaleApp />;
}
