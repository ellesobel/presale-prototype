/**
 * A single polite live region for the whole prototype.
 *
 * Counters that tick every second must not be live regions — a screen reader
 * would read the clock over everything else, continuously. Instead the page
 * sends this component a short message at the few moments that genuinely
 * changed something: a stage boundary, or crossing into the front of the line.
 * Visually hidden, so it adds nothing for sighted participants.
 */

interface AnnouncerProps {
  /** Spoken once whenever this string changes. Empty string says nothing. */
  message: string;
}

export default function Announcer({ message }: AnnouncerProps) {
  return (
    <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {message}
    </p>
  );
}
