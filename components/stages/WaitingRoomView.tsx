/**
 * Stage 1 — the waiting room.
 *
 * There is no reference screenshot of this stage, so it borrows the queue
 * screen's structure exactly rather than introducing anything new: the same
 * card, the same heading treatment, the same figure-and-label block, the same
 * bar, and the same footer line. The only difference is that it has one figure
 * to show — the countdown — instead of three.
 */

import { formatClock, formatSpoken } from "../../lib/formatTime";
import { queueSim } from "../../config/prototypeConfig";
import QueueProgressBar from "../QueueProgressBar";
import StatGroup from "../StatGroup";
import StatusCard from "../StatusCard";

interface WaitingRoomViewProps {
  /** Simulated seconds until the queue opens. */
  secondsLeft: number;
  /** 0 -> 1 through the wait, for the bar. */
  progress: number;
  onOpenHelp: () => void;
}

export default function WaitingRoomView({
  secondsLeft,
  progress,
  onOpenHelp,
}: WaitingRoomViewProps) {
  return (
    <StatusCard
      title="You Are Now In The Waiting Room"
      footNote={`QUEUE ID: ${queueSim.queueId}`}
      onOpenHelp={onOpenHelp}
    >
      <StatGroup stats={[{ value: formatClock(secondsLeft), label: "Until The Queue Opens" }]} />

      <QueueProgressBar
        progress={progress}
        label={`${formatSpoken(secondsLeft)} until the queue opens`}
      />

    </StatusCard>
  );
}
