/**
 * Ticket preferences, set while waiting and applied when seats open.
 *
 * The waiting room and the queue are the only stretches of the sale with
 * nothing to do and no clock that matters to the decision. Setting quantity,
 * budget, level, ticket type and accessibility there means the seat list opens
 * already narrowed to what this person wants — the sorting-out happens before
 * the time crunch rather than during it. The same panel sits at the top of the
 * seat list, so changing them later never means leaving the list.
 *
 * Preferences filter the listings only. The map always shows every seat, so a
 * filter can never hide the fact that something better exists.
 */

import { ticketing } from "../config/prototypeConfig";
import type { Listing, SortKey, Tier } from "./seatMapModel";

export interface TicketPrefs {
  quantity: number;
  sort: SortKey;
  /** All-in price per ticket. null means no limit. */
  minPrice: number | null;
  maxPrice: number | null;
  /** Empty means every level. */
  levels: Tier[];
  /** Ticket type ids. Empty means every type. */
  ticketTypes: string[];
  /** Only listings that include a wheelchair space. */
  adaOnly: boolean;
}

export const DEFAULT_PREFS: TicketPrefs = {
  quantity: ticketing.defaultQuantity,
  sort: "price",
  minPrice: null,
  maxPrice: null,
  levels: [],
  ticketTypes: [],
  adaOnly: false,
};

/** Everything back to default except how many tickets — that isn't a filter. */
export function resetFilters(prefs: TicketPrefs): TicketPrefs {
  return { ...DEFAULT_PREFS, quantity: prefs.quantity };
}

/** The arena's levels as the participant would say them. */
export const LEVEL_LABELS: Record<Tier, string> = {
  floor: "Floor",
  lower: "100s",
  mid: "200s",
  upper: "300s",
};

export const SORT_LABELS: Record<SortKey, string> = {
  price: "Cheapest",
  rating: "Best Seats",
  section: "Section",
};

export const TICKET_TYPES = ticketing.ticketTypes;

export function ticketTypeName(id: string): string {
  return TICKET_TYPES.find((t) => t.id === id)?.name ?? id;
}

/** "All", one type's short name, or "N Types". */
export function ticketTypesLabel(ids: string[]): string {
  if (ids.length === 0) return "All";
  if (ids.length === 1) return TICKET_TYPES.find((t) => t.id === ids[0])?.short ?? ids[0];
  return `${ids.length} Types`;
}

/** Choosing every type is the same as choosing none: store it as "all". */
export function normaliseTypes(ids: string[]): string[] {
  const unique = [...new Set(ids)];
  return unique.length >= TICKET_TYPES.length ? [] : unique;
}

export function applyPrefs(listings: Listing[], prefs: TicketPrefs): Listing[] {
  return listings.filter(
    (l) =>
      (prefs.minPrice === null || l.price >= prefs.minPrice) &&
      (prefs.maxPrice === null || l.price <= prefs.maxPrice) &&
      (prefs.levels.length === 0 || prefs.levels.includes(l.tier)) &&
      (prefs.ticketTypes.length === 0 || prefs.ticketTypes.includes(l.ticketType)) &&
      (!prefs.adaOnly || l.ada)
  );
}

/** Whether anything beyond quantity and sort narrows the list. */
export function hasFilters(prefs: TicketPrefs): boolean {
  return (
    prefs.minPrice !== null ||
    prefs.maxPrice !== null ||
    prefs.levels.length > 0 ||
    prefs.ticketTypes.length > 0 ||
    prefs.adaOnly
  );
}

/** Short labels for the active filters, for one-line summaries. */
export function filterLabels(prefs: TicketPrefs): { key: string; label: string }[] {
  const out: { key: string; label: string }[] = [];
  if (prefs.minPrice !== null && prefs.maxPrice !== null) {
    out.push({ key: "price", label: `$${prefs.minPrice}–$${prefs.maxPrice}` });
  } else if (prefs.maxPrice !== null) {
    out.push({ key: "price", label: `Under $${prefs.maxPrice}` });
  } else if (prefs.minPrice !== null) {
    out.push({ key: "price", label: `Over $${prefs.minPrice}` });
  }
  for (const level of prefs.levels) out.push({ key: `level-${level}`, label: LEVEL_LABELS[level] });
  if (prefs.ticketTypes.length) out.push({ key: "types", label: ticketTypesLabel(prefs.ticketTypes) });
  if (prefs.adaOnly) out.push({ key: "ada", label: "ADA accessible" });
  return out;
}

/** Removes one filter by the key filterLabels gave it. */
export function withoutFilter(prefs: TicketPrefs, key: string): TicketPrefs {
  if (key === "price") return { ...prefs, minPrice: null, maxPrice: null };
  if (key === "ada") return { ...prefs, adaOnly: false };
  if (key === "types") return { ...prefs, ticketTypes: [] };
  if (key.startsWith("level-")) {
    const level = key.slice("level-".length) as Tier;
    return { ...prefs, levels: prefs.levels.filter((l) => l !== level) };
  }
  return prefs;
}
