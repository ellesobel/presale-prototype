/**
 * /admin — the moderator's console. Run it in a second window next to
 * /participant on the same laptop.
 *
 * Kept simple: a participant ID and one button per task. Starting a task (or
 * Reset) puts the participant window back on that task's scenario screen with
 * a fresh site. Below: the buttons that matter during the running task, a
 * notes box, export, and the live log. Every task's detailed settings and
 * scenario text are tucked away under "Task settings".
 */

import Head from "next/head";
import { useEffect, useState, type ReactNode } from "react";
import {
  TASKS,
  TASK_NAMES,
  allSessions,
  exportCSV,
  exportJSON,
  logModerator,
  readHarness,
  readLog,
  rememberSession,
  sendCommand,
  summarise,
  useHarnessState,
  useLog,
  writeHarness,
  type HarnessCommand,
  type HarnessState,
  type Session,
  type TaskId,
} from "../lib/harness";

function update(fn: (s: HarnessState) => HarnessState) {
  writeHarness(fn(readHarness()));
}

function newSession(participantId: string, task: TaskId): Session {
  const now = Date.now();
  return { id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`, participantId, task, nonce: now, createdAt: now };
}

function useNow(ms = 500) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

/** Overrides that mean something in each task. */
const OVERRIDES: Record<TaskId, { cmd: HarnessCommand; label: string }[]> = {
  filters: [],
  seatTaken: [
    { cmd: "takeSeat", label: "Take a seat now" },
    { cmd: "endHold", label: "End hold early" },
  ],
  change: [
    { cmd: "interrupt", label: "Send friend's message" },
    { cmd: "triggerError", label: "Trigger checkout error" },
    { cmd: "endHold", label: "End hold early" },
  ],
  longQueue: [],
};

export default function AdminPage() {
  const state = useHarnessState();
  const session = state.session;
  const events = useLog(session?.id ?? null);
  const now = useNow();

  const [participantId, setParticipantId] = useState("P1");
  const [note, setNote] = useState("");
  const [editTask, setEditTask] = useState<TaskId>("filters");
  const [sessions, setSessions] = useState<Session[]>([]);

  useEffect(() => {
    if (session) {
      setParticipantId(session.participantId);
      setEditTask(session.task);
    }
    // Only when a different session is loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id]);

  useEffect(() => {
    setSessions(allSessions());
  }, [session?.id, events.length]);

  const startTask = (task: TaskId) => {
    if (session) logModerator(session.id, "session_replaced");
    const s = newSession(participantId.trim(), task);
    rememberSession(s);
    logModerator(s.id, "session_start", { participant: s.participantId, task: s.task });
    update((h) => ({ ...h, session: s }));
  };

  const command = (cmd: HarnessCommand, label: string) => {
    if (!session) return;
    logModerator(session.id, "override", { action: label });
    if (cmd === "endTask") logModerator(session.id, "task_end", { outcome: "abandoned" });
    sendCommand(cmd);
  };

  const addNote = () => {
    if (!session || !note.trim()) return;
    logModerator(session.id, "note", { text: note.trim() });
    setNote("");
  };

  const started = events.find((e) => e.type === "task_start");
  const ended = [...events].reverse().find((e) => e.type === "task_end");
  const lastScreen = [...events].reverse().find((e) => e.type === "screen");
  const screen = ended
    ? `done (${String(ended.detail?.outcome ?? "finished")})`
    : started
      ? String(lastScreen?.detail?.screen ?? "—")
      : session
        ? "reading scenario"
        : "—";
  const elapsed = started ? ((ended?.t ?? now) - started.t) / 1000 : 0;
  const sum = summarise(events, now);

  return (
    <div className="adm">
      <Head>
        <title>Admin — Usability Sessions</title>
      </Head>

      <header className="adm__head">
        <h1>Usability sessions</h1>
        <p>
          Open <code>/participant</code> in a second window. Pressing a task button resets that window to the task&apos;s
          scenario screen.
        </p>
      </header>

      <section className="adm__box adm__start">
        <label className="adm__pid">
          <span>Participant ID</span>
          <input value={participantId} onChange={(e) => setParticipantId(e.target.value)} />
        </label>
        <div className="adm__tasks">
          {TASKS.map((t) => (
            <button
              key={t}
              type="button"
              className={`adm__task ${session?.task === t ? "is-on" : ""}`}
              onClick={() => startTask(t)}
            >
              Start {TASK_NAMES[t]}
            </button>
          ))}
        </div>
      </section>

      {session && (
        <section className="adm__box">
          <div className="adm__status">
            <span>
              <strong>{session.participantId || "(no ID)"}</strong> · {TASK_NAMES[session.task]}
            </span>
            <span>
              Time on task <strong>{started ? fmt(elapsed) : "—"}</strong>
            </span>
            <span>
              Screen <strong>{screen}</strong>
            </span>
            <span>
              Filter changes <strong>{sum.filterChanges}</strong> · Seat changes <strong>{sum.seatChanges}</strong> · Errors{" "}
              <strong>{sum.errorCount}</strong>
            </span>
          </div>
          <div className="adm__btns adm__btns--wrap">
            <button type="button" onClick={() => startTask(session.task)}>
              Reset this task
            </button>
            {OVERRIDES[session.task].map((o) => (
              <button key={o.cmd} type="button" onClick={() => command(o.cmd, o.label)}>
                {o.label}
              </button>
            ))}
            <button type="button" className="adm__danger" onClick={() => command("endTask", "end task (abandoned)")}>
              End task (abandoned)
            </button>
          </div>

          <div className="adm__note">
            <input
              value={note}
              placeholder="Type an observation, Enter to log it with a timestamp"
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addNote()}
            />
            <button type="button" onClick={addNote} disabled={!note.trim()}>
              Add note
            </button>
            <button type="button" onClick={() => exportJSON(session)}>
              Export JSON
            </button>
            <button type="button" onClick={() => exportCSV(session)}>
              Export CSV
            </button>
          </div>

          <ol className="adm__log">
            {[...events].reverse().map((e, i) => (
              <li
                key={`${e.t}-${i}`}
                className={`adm__ev adm__ev--${e.source} ${e.type === "note" ? "is-note" : ""} ${e.type === "error" ? "is-error" : ""}`}
              >
                <span className="adm__t">{started ? fmt(Math.max(0, (e.t - started.t) / 1000)) : new Date(e.t).toLocaleTimeString()}</span>
                <span className="adm__type">{e.type}</span>
                <span className="adm__detail">{e.type === "note" ? String(e.detail?.text) : e.detail ? JSON.stringify(e.detail) : ""}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <details className="adm__box adm__more">
        <summary>Task settings and scenario text (optional)</summary>
        <div className="adm__tabs">
          {TASKS.map((t) => (
            <button key={t} type="button" className={editTask === t ? "is-on" : ""} onClick={() => setEditTask(t)}>
              {TASK_NAMES[t]}
            </button>
          ))}
        </div>
        <p className="adm__hint">Changes apply to the participant window immediately.</p>
        <TaskSettings task={editTask} state={state} />
      </details>

      <details className="adm__box adm__more">
        <summary>All sessions on this laptop ({sessions.length})</summary>
        <ul className="adm__sessions">
          {sessions
            .slice()
            .reverse()
            .map((s) => {
              const ss = summarise(readLog(s.id));
              return (
                <li key={s.id}>
                  <span>
                    <strong>{s.participantId || "(no ID)"}</strong> · {TASK_NAMES[s.task]} · {new Date(s.createdAt).toLocaleString()} ·{" "}
                    {ss.outcome}
                    {ss.timeOnTaskSeconds !== null ? ` · ${fmt(ss.timeOnTaskSeconds)}` : ""}
                  </span>
                  <span className="adm__btns">
                    <button type="button" onClick={() => exportJSON(s)}>
                      JSON
                    </button>
                    <button type="button" onClick={() => exportCSV(s)}>
                      CSV
                    </button>
                  </span>
                </li>
              );
            })}
        </ul>
      </details>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function TaskSettings({ task, state }: { task: TaskId; state: HarnessState }) {
  const cfg = state.configs;
  const setCfg = <K extends keyof HarnessState["configs"]>(key: K, patch: Partial<HarnessState["configs"][K]>) =>
    update((h) => ({ ...h, configs: { ...h.configs, [key]: { ...h.configs[key], ...patch } } }));

  return (
    <div>
      <Row label="Scenario text">
        <textarea
          rows={3}
          value={state.prompts[task]}
          onChange={(e) => update((h) => ({ ...h, prompts: { ...h.prompts, [task]: e.target.value } }))}
        />
      </Row>

      {task === "filters" && (
        <>
          <Row label="Filter behaviour">
            <select value={cfg.filters.mode} onChange={(e) => setCfg("filters", { mode: e.target.value as never })}>
              <option value="normal">Working normally</option>
              <option value="slow">Slow (results lag)</option>
              <option value="resetOthers">Changing one resets the others</option>
              <option value="ignoreOne">One filter is ignored</option>
            </select>
          </Row>
          {cfg.filters.mode === "slow" && (
            <Row label="Delay (ms)">
              <input type="number" min={0} step={250} value={cfg.filters.delayMs} onChange={(e) => setCfg("filters", { delayMs: Number(e.target.value) })} />
            </Row>
          )}
          {cfg.filters.mode === "ignoreOne" && (
            <Row label="Ignored filter">
              <select value={cfg.filters.ignored} onChange={(e) => setCfg("filters", { ignored: e.target.value as never })}>
                <option value="price">Price range</option>
                <option value="levels">Seat level</option>
                <option value="ticketTypes">Ticket type</option>
                <option value="ada">ADA / accessible</option>
              </select>
            </Row>
          )}
          <Row label="Fees">
            <select value={cfg.filters.feesIncluded ? "in" : "out"} onChange={(e) => setCfg("filters", { feesIncluded: e.target.value === "in" })}>
              <option value="in">Included in listed price</option>
              <option value="out">Added at checkout</option>
            </select>
          </Row>
        </>
      )}

      {task === "seatTaken" && (
        <>
          <Row label="Trigger">
            <select value={cfg.seatTaken.trigger} onChange={(e) => setCfg("seatTaken", { trigger: e.target.value as never })}>
              <option value="afterSeconds">After N seconds viewing a pick</option>
              <option value="onAddToCart">On Add To Cart</option>
              <option value="manual">Manual only (button)</option>
              <option value="natural">Random, by other buyers (normal)</option>
            </select>
          </Row>
          {cfg.seatTaken.trigger === "afterSeconds" && (
            <Row label="N seconds">
              <input type="number" min={1} value={cfg.seatTaken.afterSeconds} onChange={(e) => setCfg("seatTaken", { afterSeconds: Number(e.target.value) })} />
            </Row>
          )}
          <Row label="Notification">
            <select value={cfg.seatTaken.notify} onChange={(e) => setCfg("seatTaken", { notify: e.target.value as never })}>
              <option value="modal">Pop-up</option>
              <option value="banner">Inline banner (normal)</option>
              <option value="silent">Silent — seats just disappear</option>
            </select>
          </Row>
          <Row label="Message">
            <textarea rows={2} value={cfg.seatTaken.message} onChange={(e) => setCfg("seatTaken", { message: e.target.value })} />
          </Row>
          <Row label="Recovery help">
            <select value={cfg.seatTaken.recovery} onChange={(e) => setCfg("seatTaken", { recovery: e.target.value as never })}>
              <option value="suggest">Suggest similar seats (participant chooses)</option>
              <option value="autoMove">Auto-move to similar seats (normal)</option>
              <option value="none">None</option>
            </select>
          </Row>
          <Row label="Hold timer">
            <label className="adm__check">
              <input type="checkbox" checked={cfg.seatTaken.holdTimer} onChange={(e) => setCfg("seatTaken", { holdTimer: e.target.checked })} /> On
            </label>
          </Row>
          {cfg.seatTaken.holdTimer && (
            <Row label="Hold length (s)">
              <input type="number" min={10} value={cfg.seatTaken.holdSeconds} onChange={(e) => setCfg("seatTaken", { holdSeconds: Number(e.target.value) })} />
            </Row>
          )}
        </>
      )}

      {task === "change" && (
        <>
          <Row label="Friend's message">
            <select value={cfg.change.interruption} onChange={(e) => setCfg("change", { interruption: e.target.value as never })}>
              <option value="onCheckout">On first reaching checkout</option>
              <option value="manual">Manual only (button)</option>
              <option value="off">Off</option>
            </select>
          </Row>
          <Row label="Friend's name">
            <input value={cfg.change.interruptionSender} onChange={(e) => setCfg("change", { interruptionSender: e.target.value })} />
          </Row>
          <Row label="Message text">
            <textarea rows={3} value={cfg.change.interruptionMessage} onChange={(e) => setCfg("change", { interruptionMessage: e.target.value })} />
          </Row>
          <Row label="Changing seats">
            <select value={cfg.change.swapFrom} onChange={(e) => setCfg("change", { swapFrom: e.target.value as never })}>
              <option value="cart">From checkout, tickets stay held (normal)</option>
              <option value="mapOnly">Must remove tickets, then re-pick</option>
            </select>
          </Row>
          <Row label="Timer on change">
            <label className="adm__check">
              <input type="checkbox" checked={cfg.change.timerResetsOnChange} onChange={(e) => setCfg("change", { timerResetsOnChange: e.target.checked })} /> Resets when seats are swapped
            </label>
          </Row>
          <Row label="New price">
            <select value={cfg.change.priceChange} onChange={(e) => setCfg("change", { priceChange: e.target.value as never })}>
              <option value="quiet">Shown quietly (normal)</option>
              <option value="clear">Called out: old → new total</option>
            </select>
          </Row>
          <Row label="Checkout">
            <select value={cfg.change.friction} onChange={(e) => setCfg("change", { friction: e.target.value as never })}>
              <option value="standard">Standard (normal)</option>
              <option value="extraStep">Extra confirm step</option>
              <option value="validationError">One payment error on first try</option>
            </select>
          </Row>
        </>
      )}

      {task === "longQueue" && (
        <>
          <Row label="Queue length (min)">
            <input type="number" min={1} step={1} value={cfg.longQueue.queueMinutes} onChange={(e) => setCfg("longQueue", { queueMinutes: Number(e.target.value) })} />
          </Row>
          <Row label="Odds of getting tickets">
            <select value={String(cfg.longQueue.supply)} onChange={(e) => setCfg("longQueue", { supply: Number(e.target.value) })}>
              <option value="1">Normal (tickets left at your turn)</option>
              <option value="0.9">Medium (sells out near your turn)</option>
              <option value="0.8">Low (~30% at start, sells out ~2/3 through)</option>
              <option value="0.7">Very low (~10% at start, sells out ~60% through)</option>
            </select>
          </Row>
          <Row label="Estimate starts at (min)">
            <input type="number" min={0} step={1} value={cfg.longQueue.estimateStartMinutes} onChange={(e) => setCfg("longQueue", { estimateStartMinutes: Number(e.target.value) })} />
          </Row>
          <Row label="Estimate jumps at (min into queue)">
            <input type="number" min={0} step={0.5} value={cfg.longQueue.jumpAtMinutes} onChange={(e) => setCfg("longQueue", { jumpAtMinutes: Number(e.target.value) })} />
          </Row>
          <p className="adm__hint">
            The time-left estimate shows the first figure and counts down, then jumps up to the real time left at the
            second (0 = accurate from the start). All of these apply from the next Start / Reset.
          </p>
        </>
      )}

      {(task === "seatTaken" || task === "change") && (
        <>
          <Row label="Queue before task (s)">
            <input type="number" min={5} value={state.shortQueueSeconds} onChange={(e) => update((h) => ({ ...h, shortQueueSeconds: Number(e.target.value) }))} />
          </Row>
          <p className="adm__hint">Shared by tasks 2 and 3; applies from the next Start / Reset.</p>
        </>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="adm__row">
      <span>{label}</span>
      {children}
    </div>
  );
}
