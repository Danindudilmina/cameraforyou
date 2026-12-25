import type { UnitNext } from "./service";

/*
 * The page a scan opens by itself (owner, 25 Dec 2026): the pickup, the return or the gear check
 * that comes next, so staff don't tap through the booking. Opening a page changes nothing:
 * the booking only moves on Finish pickup or Finish return.
 */

const page = (code: string, step: "pickup" | "return", unit?: string) => `/admin/bookings/${code}/${step}${unit ? `?scan=${encodeURIComponent(unit)}` : ""}`;

/** An item's QR: only when it is due out today (or late to go out), out now, or back and not checked. */
export function openForUnit(next: UnitNext, shortCode: string): string | undefined {
  if (next.kind === "pickup" || next.kind === "return") return page(next.code, next.kind, shortCode);
  if (next.kind === "inspect") return page(next.code, "return");
  return undefined;
}

/** A booking's QR: the same next step as the main button on the booking page, or the booking itself. */
export function openForBooking(b: { code: string; status: string; toCheck: boolean }): string {
  if (b.status === "confirmed") return page(b.code, "pickup");
  if (b.status === "picked_up" || (b.status === "returned" && b.toCheck)) return page(b.code, "return");
  return `/admin/bookings/${b.code}`;
}
