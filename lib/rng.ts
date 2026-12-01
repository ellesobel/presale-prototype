/**
 * Seeded randomness, shared by the queue and the seat map.
 *
 * Everything random in this prototype runs through here so that a session is
 * reproducible end to end: the same queue, the same sold-out seats, the same
 * prices, for every participant. Realism without losing comparability.
 */

/** mulberry32 — small, fast, and good enough for a simulation like this. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable string -> int, so a section's seats depend only on its name. */
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
