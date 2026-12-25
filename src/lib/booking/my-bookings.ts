import "server-only";
import { getMessages } from "@/i18n";
import { one } from "@/lib/cn";
import { lateBy } from "@/lib/late";
import { createAdminClient } from "@/lib/supabase/admin";
import { agreedLateRule, lateFee, leftToPay, type LedgerLine } from "./counter";
import { readMine, readNumber } from "./mine";
import { getBookingSettings } from "./quote";
import type { BookingStatus } from "./service";
import { statusKind, type StatusKind } from "./status-look";
import { tokenMatches } from "./token";

/** `k` null: this device has no key for it; the number entered here opens it. */
export type MyBooking = { code: string; k: string | null; status: BookingStatus; pickupAt: string; returnAt: string; place: string; rentalFee: number; items: string[]; kind: StatusKind; /** "3 hours late", only when overdue. */ late?: string; /** Late fee so far, only when overdue (0 = none yet). */ lateFee?: number; /** Rental still to pay (0 = paid). Null: a slip is being checked, or the booking ended without going ahead. */ toPay: number | null };

/** The grace hours saved on the booking when it was made. */
function agreedGrace(snapshot: unknown): number | null {
  const hours = (snapshot as { grace_hours?: unknown } | null)?.grace_hours;
  return typeof hours === "number" ? hours : null;
}

/** Waiting for an advance: only that is asked for now; the rest is paid at pickup. */
function toPayNow(status: BookingStatus, advance: number, owed: number | null): number | null {
  return owed && status === "awaiting_payment" && advance > 0 ? Math.min(owed, advance) : owed;
}

/** Nothing more will happen with these: listed under "Past bookings". */
const PAST: BookingStatus[] = ["closed", "cancelled", "expired", "rejected", "no_show"];

const COLS = "code, status, pickup_at, return_at, rental_fee, advance_amount, access_token_hash, locations (name), price_snapshot, booking_items (daily_price, products (name)), booking_events (to_status), payments (kind, method, amount, status, corrects:corrects_payment_id)";

/**
 * The bookings placed on this phone, each checked against its private key, and those of the number
 * entered here (owner, 24 Dec 2026: on any device, without proof). Current ones first by
 * pickup time, then past ones, newest first. A checkout that was started but never sent is left out.
 */
export async function myBookings(): Promise<{ current: MyBooking[]; past: MyBooking[]; byNumber: boolean }> {
  const [mine, number] = await Promise.all([readMine(), readNumber()]);
  if (!mine.length && !number) return { current: [], past: [], byNumber: false };
  const db = createAdminClient();
  const [held, theirs] = await Promise.all([
    mine.length ? db.from("bookings").select(COLS).in("code", mine.map((m) => m.code)).neq("status", "held") : null,
    number ? db.from("bookings").select(`${COLS}, customers!inner (phone)`).eq("customers.phone", number).neq("status", "held").order("pickup_at", { ascending: false }).limit(50) : null,
  ]);
  for (const r of [held, theirs]) if (r?.error) console.error("myBookings failed:", r.error.message);
  const rows = new Map([...(theirs?.data ?? []), ...(held?.data ?? [])].map((b) => [b.code as string, b]));
  const ofNumber = new Set((theirs?.data ?? []).map((b) => b.code as string));
  const { graceHours, lateFeeOn } = await getBookingSettings();
  const now = new Date();
  const all = [...rows.values()]
    .sort((a, b) => new Date(b.pickup_at).getTime() - new Date(a.pickup_at).getTime())
    .map((b) => {
      const k = mine.find((m) => m.code === b.code)?.k ?? null;
      return { ...b, k: tokenMatches(k, b.access_token_hash) ? k : null };
    })
    .filter((b) => b.k || ofNumber.has(b.code))
    .filter((b) => b.status !== "expired" || (b.booking_events ?? []).some((e) => e.to_status !== "held" && e.to_status !== "expired"))
    .map((b) => {
      const kind = statusKind({ status: b.status as BookingStatus, pickupAt: b.pickup_at as string, returnAt: b.return_at as string }, graceHours, now);
      const counts = new Map<string, number>();
      for (const i of b.booking_items ?? []) {
        const name = one(i.products)?.name;
        if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
      }
      return {
        code: b.code as string,
        k: b.k,
        status: b.status as BookingStatus,
        kind,
        // The same sum as on the booking's own page and at the return (returnQuote).
        lateFee: kind === "overdue" ? lateFee(new Date(b.return_at as string), now, agreedGrace(b.price_snapshot) ?? graceHours, (b.booking_items ?? []).reduce((n, i) => n + (i.daily_price as number), 0), agreedLateRule(b.price_snapshot, lateFeeOn)).fee : undefined,
        late: kind === "overdue" ? lateBy(new Date(b.return_at as string), now, getMessages().admin.today.late) : undefined,
        pickupAt: b.pickup_at as string,
        returnAt: b.return_at as string,
        place: one(b.locations)?.name ?? "",
        rentalFee: b.rental_fee as number,
        toPay: PAST.includes(b.status as BookingStatus) && b.status !== "closed" ? null : toPayNow(b.status as BookingStatus, b.advance_amount as number, leftToPay(b.rental_fee as number, (b.payments ?? []) as LedgerLine[])),
        items: [...counts].map(([name, n]) => (n > 1 ? `${name} × ${n}` : name)),
      };
    });
  // Late gear first, then missed pickups, then by pickup time.
  const urgency = (b: MyBooking) => (b.kind === "overdue" ? 0 : b.kind === "missed" ? 1 : 2);
  return { current: all.filter((b) => !PAST.includes(b.status)).reverse().sort((a, b) => urgency(a) - urgency(b)), past: all.filter((b) => PAST.includes(b.status)), byNumber: number !== null };
}
