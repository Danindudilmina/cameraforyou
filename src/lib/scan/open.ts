import type { UnitNext } from "./service";

/**
 * The booking page a scanned item opens by itself (owner, 25 Dec 2026): staff see who, the money and
 * the dates first, then tap Start pickup or Start return there. Only when the item is due out today
 * (or late to go out), out now, or back and not checked. `scan` lets that button tick this item.
 */
export function openForUnit(next: UnitNext, shortCode: string): string | undefined {
  if (next.kind === "pickup" || next.kind === "return") return `/admin/bookings/${next.code}?scan=${encodeURIComponent(shortCode)}`;
  if (next.kind === "inspect") return `/admin/bookings/${next.code}`;
  return undefined;
}
