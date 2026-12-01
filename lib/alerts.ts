/**
 * Sound alerts, so the participant can step away from a long wait.
 *
 * Tones are synthesised with the Web Audio API — no audio files, nothing to
 * load. Browsers only allow sound after a user gesture, so the alert toggle
 * itself unlocks audio and plays a short confirmation; that also tells the
 * participant their volume is up, before it matters.
 *
 * When the tab is in the background, the page title changes too, so an alert
 * is still visible from another tab even with the sound off.
 */

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Must be called from a click: browsers refuse audio until there's been one. */
export function unlockAudio(): void {
  audio();
}

export type AlertKind = "confirm" | "queueOpen" | "queueEnding" | "seatsOpen" | "almostSoldOut" | "soldOut";

/** Each alert's notes: frequency in Hz, start offset and length in seconds. */
const PATTERNS: Record<AlertKind, [number, number, number][]> = {
  // One soft note: "alerts are on".
  confirm: [[880, 0, 0.14]],
  // Two rising notes: something has started.
  queueOpen: [
    [660, 0, 0.16],
    [990, 0.2, 0.24],
  ],
  // Three quick notes: come back now.
  queueEnding: [
    [880, 0, 0.12],
    [880, 0.18, 0.12],
    [880, 0.36, 0.12],
  ],
  // A rising run: it's your turn.
  seatsOpen: [
    [660, 0, 0.14],
    [830, 0.16, 0.14],
    [990, 0.32, 0.14],
    [1320, 0.48, 0.34],
  ],
  // Two quick high notes: hurry.
  almostSoldOut: [
    [990, 0, 0.1],
    [990, 0.15, 0.1],
  ],
  // A falling pair: it's over.
  soldOut: [
    [660, 0, 0.22],
    [440, 0.26, 0.4],
  ],
};

export function playAlert(kind: AlertKind): void {
  const ac = audio();
  if (!ac) return;
  const now = ac.currentTime;

  for (const [freq, start, length] of PATTERNS[kind]) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    // Short attack and release so notes don't click.
    gain.gain.setValueAtTime(0, now + start);
    gain.gain.linearRampToValueAtTime(0.22, now + start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + start + length);
    osc.connect(gain).connect(ac.destination);
    osc.start(now + start);
    osc.stop(now + start + length + 0.02);
  }
}

/* ------------------------------------------------------------------ *
 * Tab title, for when the participant is looking at another tab
 * ------------------------------------------------------------------ */

let baseTitle: string | null = null;
let restoreBound = false;

/** Prefixes the tab title until the participant comes back to this tab. */
export function flagTitle(message: string): void {
  if (typeof document === "undefined" || document.visibilityState === "visible") return;
  if (baseTitle === null) baseTitle = document.title.replace(/^🔔 .*? — /, "");
  document.title = `🔔 ${message} — ${baseTitle}`;

  if (!restoreBound) {
    restoreBound = true;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && baseTitle !== null) {
        document.title = baseTitle;
        baseTitle = null;
      }
    });
  }
}
