/**
 * Time formatting shared by every countdown in the prototype, so the waiting
 * room, the queue and (later) the checkout all read the same way.
 */

/** 63 -> "1:03", 9 -> "0:09", 3700 -> "1:01:40". Never returns a negative. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/**
 * The same duration said out loud, for screen readers and for the reassurance
 * line under the clock. A bare "1:03" is ambiguous when read aloud.
 */
export function formatSpoken(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  if (s < 60) return `${s} second${s === 1 ? "" : "s"}`;

  const minutes = Math.floor(s / 60);
  const seconds = s % 60;
  const minutePart = `${minutes} minute${minutes === 1 ? "" : "s"}`;
  if (seconds === 0) return minutePart;
  return `${minutePart} ${seconds} second${seconds === 1 ? "" : "s"}`;
}

/**
 * A deliberately coarse estimate — "about 2 minutes" rather than "1:47".
 *
 * Research note: a precise countdown that visibly disagrees with reality reads
 * as a broken promise. Rounding the *estimate* while keeping the *countdown*
 * exact lets the interface be honest about which of the two it can guarantee.
 */
export function formatEstimate(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  if (s <= 30) return "under a minute";
  if (s < 90) return "about a minute";
  const minutes = Math.round(s / 60);
  return `about ${minutes} minutes`;
}

/** 2470 -> "2,470". Large counts are much easier to scan with separators. */
export function formatCount(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString("en-US");
}
