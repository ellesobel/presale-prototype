/**
 * /participant — what the participant sees: the scenario, a Start button, the
 * site, and an "I'm done" button. No moderator panel and no test wording.
 *
 * Driven entirely from /admin in another window: a new session (or Reset)
 * returns this page to the scenario screen with a fresh, seeded site, and the
 * admin's settings apply live.
 *
 * Task 1 (filters) runs the full flow — waiting room, queue. Tasks 2
 * and 3 open on a short queue (30 s) and go straight to picking seats.
 * Task 4 opens on a long queue with (by default) low odds; instead of "I'm
 * done" the participant has "Leave the queue", and the log records what the
 * queue card showed at that moment against what would really have happened.
 */

import Head from "next/head";
import { useCallback, useEffect, useState } from "react";
import { timing } from "../config/prototypeConfig";
import {
  DEFAULT_SETTINGS,
  getQueueReading,
  logEvent,
  setLogSession,
  setSettings,
  settingsFor,
  useCommandRelay,
  useHarnessState,
  type HarnessCommand,
} from "../lib/harness";
import { resetSchedule, setEstimateOverride, setInventoryFactor, simulationSummary } from "../lib/queueModel";
import { resetArena } from "../lib/seatMapModel";
import { PresaleApp } from "./index";

/** Task 1 (filters): the queue length after its 1-minute waiting room. */
const FILTERS_QUEUE_SECONDS = 30;

/**
 * Sets the queue's length for this run. The stage machine and queue model
 * read `timing.queueSeconds` live, so changing it (and rebuilding the cached
 * queue) before the site mounts is all a shorter queue needs.
 */
function setQueueSeconds(seconds: number) {
  (timing as { queueSeconds: number }).queueSeconds = seconds;
  resetSchedule();
}

type Phase = "prompt" | "running" | "done";

export default function ParticipantPage() {
  const state = useHarnessState();
  const session = state.session;
  const [phase, setPhase] = useState<Phase>("prompt");
  const [showPrompt, setShowPrompt] = useState(false);

  // Every Start / Reset from admin: back to the scenario screen, logging to the new session.
  useEffect(() => {
    setPhase("prompt");
    setShowPrompt(false);
    setLogSession(session?.id ?? null);
  }, [session?.id, session?.nonce]);

  // The active task's settings, live.
  useEffect(() => {
    setSettings(session ? settingsFor(state, session.task) : DEFAULT_SETTINGS);
  }, [state, session]);

  const onCommand = useCallback((cmd: HarnessCommand) => {
    if (cmd === "endTask") setPhase("done");
  }, []);
  useCommandRelay(onCommand);

  // Room for the task bar under the site.
  useEffect(() => {
    if (phase !== "running") return;
    document.body.classList.add("has-taskbar");
    return () => document.body.classList.remove("has-taskbar");
  }, [phase]);

  const begin = () => {
    if (!session) return;
    // A fresh, identically seeded site for every run.
    resetArena();
    const long = state.configs.longQueue;
    setInventoryFactor(session.task === "longQueue" ? long.supply : 1);
    // Task 4: an estimate that starts too low and later jumps up.
    setEstimateOverride(
      session.task === "longQueue" && long.estimateStartMinutes > 0
        ? { startSeconds: long.estimateStartMinutes * 60, jumpAtSeconds: long.jumpAtMinutes * 60 }
        : null
    );
    setQueueSeconds(
      session.task === "filters"
        ? FILTERS_QUEUE_SECONDS
        : session.task === "longQueue"
          ? Math.round(long.queueMinutes * 60)
          : state.shortQueueSeconds
    );
    logEvent("task_start", { task: session.task, participant: session.participantId });
    setPhase("running");
  };

  const finish = () => {
    logEvent("task_end", { outcome: "finished" });
    setPhase("done");
  };

  /** Task 4: what the card said when they left, against what would really have happened. */
  const leaveQueue = () => {
    const r = getQueueReading();
    logEvent("gave_up", {
      ...(r ?? { note: "not in the queue" }),
      wouldHaveGotTickets: !simulationSummary().sellsOut,
    });
    logEvent("task_end", { outcome: "gave_up" });
    setPhase("done");
  };
  const isLongQueue = session?.task === "longQueue";

  const prompt = session ? state.prompts[session.task] : "";
  // A scenario's first line is its headline; the rest is the detail.
  const [headline, ...rest] = prompt.split("\n");
  const details = rest.join("\n").trim();
  const scenario = (
    <>
      {details ? <strong className="pscreen__headline">{headline}</strong> : null}
      <span className="pscreen__details">{details || headline}</span>
    </>
  );

  return (
    <>
      <Head>
        <title>Ticketmaster</title>
      </Head>

      {!session && (
        <div className="pscreen">
          <div className="pscreen__card">
            <p className="pscreen__lead">Please wait — we&apos;ll begin in a moment.</p>
          </div>
        </div>
      )}

      {session && phase === "prompt" && (
        <div className="pscreen">
          <div className="pscreen__card">
            <h1 className="pscreen__title">Your Scenario</h1>
            <p className="pscreen__prompt">{scenario}</p>
            <button type="button" className="btn btn--big pscreen__go" onClick={begin}>
              Start
            </button>
          </div>
        </div>
      )}

      {session && phase === "running" && (
        <>
          <PresaleApp
            key={session.nonce}
            startStage={session.task === "filters" ? undefined : "queue"}
            hideModerator
          />
          {showPrompt && (
            <div className="taskbar__panel" id="scenario-panel" role="region" aria-label="Scenario">
              <p className="pscreen__prompt">{scenario}</p>
            </div>
          )}
          <div className="taskbar">
            <button
              type="button"
              className="taskbar__toggle"
              onClick={() => setShowPrompt((v) => !v)}
              aria-expanded={showPrompt}
              aria-controls="scenario-panel"
            >
              {showPrompt ? "Hide scenario" : "Show scenario"}
            </button>
            {isLongQueue ? (
              <button type="button" className="taskbar__done" onClick={leaveQueue}>
                Leave the queue
              </button>
            ) : (
              <button type="button" className="taskbar__done" onClick={finish}>
                I&apos;m done
              </button>
            )}
          </div>
        </>
      )}

      {session && phase === "done" && (
        <div className="pscreen">
          <div className="pscreen__card">
            <p className="pscreen__lead">
              {isLongQueue ? "You left the queue. " : ""}Thank you! Let the moderator know you&apos;ve finished.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
