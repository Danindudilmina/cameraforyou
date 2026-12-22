import "server-only";
import { one } from "@/lib/cn";
import { createAdminClient } from "@/lib/supabase/admin";
import { readMine } from "./mine";
import { getBookingSettings } from "./quote";
import type { BookingStatus } from "./service";
import { statusKind, type StatusKind } from "./status-look";
import { tokenMatches } from "./token";

export type MyBooking = { code: string; k: string; status: BookingStatus; pickupAt: string; returnAt: string; place: string; rentalFee: number; items: string[]; kind: StatusKind };

/** Nothing more will happen with these: listed under "Past bookings". */
const PAST: BookingStatus[] = ["closed", "cancelled", "expired", "rejected", "no_show"];

/**
 * The bookings placed on this phone, each checked against its private key: current ones first by
 * pickup time, then past ones, newest first. A checkout that was started but never sent is left out.
 */
export async function myBookings(): Promise<{ current: MyBooking[]; past: MyBooking[] }> {
  const mine = await readMine();
  if (!mine.length) return { current: [], past: [] };
  const { data, error } = await createAdminClient()
    .from("bookings")
    .select("code, status, pickup_at, return_at, rental_fee, access_token_hash, locations (name), booking_items (products (name)), booking_events (to_status)")
    .in("code", mine.map((m) => m.code))
    .neq("status", "held")
    .order("pickup_at", { ascending: false });
  if (error) console.error("myBookings failed:", error.message);
  const { graceHours } = await getBookingSettings();
  const now = new Date();
  const all = (data ?? [])
    .map((b) => ({ ...b, k: mine.find((m) => m.code === b.code)!.k }))
    .filter((b) => tokenMatches(b.k, b.access_token_hash))
    .filter((b) => b.status !== "expired" || (b.booking_events ?? []).some((e) => e.to_status !== "held" && e.to_status !== "expired"))
    .map((b) => {
      const counts = new Map<string, number>();
      for (const i of b.booking_items ?? []) {
        const name = one(i.products)?.name;
        if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
      }
      return {
        code: b.code as string,
        k: b.k,
        status: b.status as BookingStatus,
        kind: statusKind(b.status as BookingStatus, b.return_at as string, graceHours, now),
        pickupAt: b.pickup_at as string,
        returnAt: b.return_at as string,
        place: one(b.locations)?.name ?? "",
        rentalFee: b.rental_fee as number,
        items: [...counts].map(([name, n]) => (n > 1 ? `${name} × ${n}` : name)),
      };
    });
  return { current: all.filter((b) => !PAST.includes(b.status)).reverse(), past: all.filter((b) => PAST.includes(b.status)) };
}
