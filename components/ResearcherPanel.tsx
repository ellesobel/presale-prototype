/**
 * Moderator controls. Hidden from participants by default.
 *
 * Open it with Ctrl + Shift + D, or load the page with ?researcher=1 to keep a
 * small handle visible. It deliberately has no on-screen entry point otherwise:
 * a visible "skip" button in a study about time pressure changes the behaviour
 * being measured.
 */

import { useEffect, useState } from "react";
import { researcher, stages, timing } from "../config/prototypeConfig";
import { simulationSummary } from "../lib/queueModel";
import type { PresaleMachine, Stage } from "../lib/usePresaleMachine";
import { SELL_OUT_EVENT } from "./stages/TicketsView";

interface ResearcherPanelProps {
  machine: PresaleMachine;
  /** Resets the machine *and* the session-scoped UI (tips, help panel). */
  onReset: () => void;
}

export default function ResearcherPanel({ machine, onReset }: ResearcherPanelProps) {
  const [open, setOpen] = useState(false);
  const [handleVisible, setHandleVisible] = useState(false);

  // ?researcher=1 keeps a handle on screen for sessions where you would rather
  // not reach for a keyboard shortcut over the participant's shoulder.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("researcher") === "1") setHandleVisible(true);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && (e.key === "D" || e.key === "d")) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Derived from the seeded schedule, so this is the same every session.
  const sim = simulationSummary();

  if (!open) {
    return handleVisible ? (
      <button type="button" className="rp__handle" onClick={() => setOpen(true)}>
        Moderator
      </button>
    ) : null;
  }

  const stageNames: Stage[] = ["waiting", "queue", "tickets"];

  return (
    <div className="rp" role="region" aria-label="Moderator controls">
      <div className="rp__head">
        <strong className="rp__title">Moderator</strong>
        <button type="button" className="rp__x" onClick={() => setOpen(false)} aria-label="Hide moderator controls">
          ×
        </button>
      </div>

      <div className="rp__row">
        <span className="rp__key">Stage</span>
        <span className="rp__val">
          {machine.stage}
          {machine.stageRemaining !== null && ` · ${machine.stageRemaining.toFixed(1)}s left`}
        </span>
      </div>

      <div className="rp__row">
        <span className="rp__key">Elapsed</span>
        <span className="rp__val">{machine.totalElapsed.toFixed(1)}s simulated</span>
      </div>

      <div className="rp__group">
        <span className="rp__key">Speed</span>
        <div className="rp__btns">
          {researcher.speedPresets.map((preset) => (
            <button
              key={preset.value}
              type="button"
              className={`rp__btn ${machine.speed === preset.value ? "is-on" : ""}`}
              onClick={() => machine.setSpeed(preset.value)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rp__group">
        <span className="rp__key">Jump to</span>
        <div className="rp__btns">
          {stageNames.map((stage) => (
            <button
              key={stage}
              type="button"
              className={`rp__btn ${machine.stage === stage ? "is-on" : ""}`}
              onClick={() => machine.goToStage(stage)}
            >
              {stages.find((s) => s.id === stage)?.label ?? stage}
            </button>
          ))}
        </div>
      </div>

      <div className="rp__group">
        <div className="rp__btns">
          <button type="button" className="rp__btn" onClick={() => machine.setPaused(!machine.paused)}>
            {machine.paused ? "Resume" : "Pause"}
          </button>
          <button type="button" className="rp__btn" onClick={machine.skipStage}>
            Skip stage
          </button>
          {/* Only meaningful on the seat map, where the sale is live. */}
          <button
            type="button"
            className="rp__btn"
            disabled={machine.stage !== "tickets"}
            onClick={() => window.dispatchEvent(new Event(SELL_OUT_EVENT))}
          >
            Sell out now
          </button>
          <button type="button" className="rp__btn rp__btn--warn" onClick={onReset}>
            Reset session
          </button>
        </div>
      </div>

      <p className="rp__note">
        Durations live in <code>config/prototypeConfig.ts</code> — currently{" "}
        {timing.waitingRoomSeconds}s waiting, {timing.queueSeconds}s queue.
        Toggle this panel with {researcher.shortcutHint}.
      </p>

      {/* What the current simulation settings actually produce. Mainly so it is
          obvious before a session whether the sale runs out of tickets before
          the participant reaches the front. */}
      <p className="rp__note">
        {sim.peopleServed.toLocaleString("en-US")} people ahead buy{" "}
        {sim.ticketsSold.toLocaleString("en-US")} tickets ({sim.averagePerPerson.toFixed(2)} each).{" "}
        {sim.ticketsAtFront.toLocaleString("en-US")} seats on the map when you arrive.
      </p>
    </div>
  );
}
