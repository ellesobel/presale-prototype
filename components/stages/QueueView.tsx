/**
 * Stage 2 — the queue.
 *
 * Two figures: the approximate time left, and to its right the estimated
 * chance of getting tickets ("Your Ticket Odds"). The raw counts behind the
 * chance — tickets remaining and people ahead — sit one hover away under its
 * caption, so the card stays calm but nothing is hidden from a participant
 * who wants to check the maths.
 * Then the bar, then the queue ID under a hairline rule.
 */

import { formatClock, formatCount, formatSpoken } from "../../lib/formatTime";
import type { QueueSnapshot } from "../../lib/queueModel";
import { queueSim } from "../../config/prototypeConfig";
import QueueProgressBar from "../QueueProgressBar";
import StatusCard from "../StatusCard";

interface QueueViewProps {
  snapshot: QueueSnapshot;
  onOpenHelp: () => void;
}

export default function QueueView({ snapshot, onOpenHelp }: QueueViewProps) {
  // Only reachable when the test harness makes tickets scarcer than the line:
  // the sale runs out before the participant's turn.
  if (snapshot.soldOut) {
    return (
      <StatusCard title="Tickets Are Sold Out" footNote={`QUEUE ID: ${queueSim.queueId}`} onOpenHelp={onOpenHelp}>
        <p className="queue__soldout">All tickets for this event have been sold. Thanks for waiting.</p>
      </StatusCard>
    );
  }

  return (
    <StatusCard
      title="You Are Now In The Queue"
      footNote={`QUEUE ID: ${queueSim.queueId}`}
      onOpenHelp={onOpenHelp}
    >
      <dl className="stats">
        <div className="stat">
          {/* Not live regions: per-second figures wired to one would interrupt
              a screen reader continuously. See <Announcer />. */}
          <dd className="stat__value">{formatClock(snapshot.secondsLeft)}</dd>
          <dt className="stat__label">Approximate Time Left</dt>
        </div>
        <div className="stat">
          <dd className="stat__value">{snapshot.chance}%</dd>
          <dt className="stat__label">
            {/* A button so the popup is reachable by keyboard too; hover and
                focus both open it, purely in CSS. */}
            <button type="button" className="odds" aria-describedby="odds-pop">
              Your Ticket Odds
              <span className="odds__pop" id="odds-pop" role="tooltip">
                <span className="odds__row">
                  <span className="odds__key">Tickets Remaining</span>
                  <span className="odds__val">{formatCount(snapshot.ticketsRemaining)}</span>
                </span>
                <span className="odds__row">
                  <span className="odds__key">People Ahead</span>
                  <span className="odds__val">{formatCount(snapshot.peopleAhead)}</span>
                </span>
              </span>
            </button>
          </dt>
        </div>
      </dl>

      <QueueProgressBar
        progress={snapshot.progress}
        label={`${formatSpoken(snapshot.secondsLeft)} remaining, ${
          snapshot.chance
        } percent estimated chance of getting tickets`}
      />
    </StatusCard>
  );
}
