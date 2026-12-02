/**
 * /admin — the moderator's console. Run it in a second window next to
 * /participant on the same laptop.
 *
 * Just the essentials: one button per task. Starting a task puts the
 * participant window on that task's scenario screen with a fresh site.
 * Everything else (scenario text, each task's behaviour) is set in code:
 * lib/harness.ts. The session is still logged in the background.
 */

import Head from "next/head";
import { TASKS, TASK_NAMES, logModerator, readHarness, rememberSession, useHarnessState, writeHarness, type Session, type TaskId } from "../lib/harness";

function newSession(task: TaskId): Session {
  const now = Date.now();
  return { id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`, participantId: "", task, nonce: now, createdAt: now };
}

export default function AdminPage() {
  const session = useHarnessState().session;

  const startTask = (task: TaskId) => {
    if (session) logModerator(session.id, "session_replaced");
    const s = newSession(task);
    rememberSession(s);
    logModerator(s.id, "session_start", { task: s.task });
    writeHarness({ ...readHarness(), session: s });
  };

  return (
    <div className="adm">
      <Head>
        <title>Admin — Usability Sessions</title>
      </Head>

      <header className="adm__head">
        <h1>Usability sessions</h1>
        <p>
          Open <code>participant</code> in a second window. Pressing a task starts it there from the beginning.
        </p>
      </header>

      <section className="adm__box adm__start">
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
        {session && TASKS.includes(session.task) && (
          <p className="adm__hint">
            Running: <strong>{TASK_NAMES[session.task]}</strong>. Press it again to restart.
          </p>
        )}
      </section>
    </div>
  );
}
