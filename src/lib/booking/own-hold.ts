import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { pickupAt, returnAt, type ChosenDates } from "@/lib/catalogue/dates";
import { readMine } from "./mine";
import { tokenMatches } from "./token";

/** Unfinished bookings started on this phone (the saved key is checked). */
export async function ownHeldIds(): Promise<string[]> {
  const mine = await readMine();
  if (!mine.length) return [];
  const { data } = await createAdminClient()
    .from("bookings")
    .select("id, code, access_token_hash")
    .eq("status", "held")
    .in("code", mine.map((m) => m.code));
  return (data ?? []).filter((b) => tokenMatches(mine.find((m) => m.code === b.code)?.k, b.access_token_hash)).map((b) => b.id as string);
}

/**
 * Units that only these unfinished bookings keep busy for the dates, per product. Going back from
 * Review must not tell customers their gear is taken when they are the one holding it. A unit that
 * anything else also needs is not counted.
 */
export async function unitsHeldOnlyBy(bookingIds: string[], dates: ChosenDates, placeSlug: string, prepGapHours: number): Promise<Map<string, number>> {
  const free = new Map<string, number>();
  if (!bookingIds.length) return free;
  const end = new Date(returnAt(dates).getTime() + prepGapHours * 3_600_000);
  const time = `[${pickupAt(dates).toISOString()},${end.toISOString()})`;
  const db = createAdminClient();
  const now = new Date().toISOString();
  const live = `expires_at.is.null,expires_at.gt.${now}`;
  const { data: held } = await db
    .from("unit_reservations")
    .select("unit_id, units!unit_id!inner (product_id, active, archived_at, condition, locations!location_id!inner (slug))")
    .in("booking_id", bookingIds)
    .eq("active", true)
    .or(live)
    .overlaps("period", time)
    .eq("units.active", true)
    .is("units.archived_at", null)
    .neq("units.condition", "retired")
    .eq("units.locations.slug", placeSlug);
  if (!held?.length) return free;
  const { data: all, error } = await db
    .from("unit_reservations")
    .select("unit_id, booking_id")
    .in("unit_id", held.map((h) => h.unit_id))
    .eq("active", true)
    .or(live)
    .overlaps("period", time);
  if (error) return free;
  const taken = new Set(all.filter((r) => !r.booking_id || !bookingIds.includes(r.booking_id)).map((r) => r.unit_id));
  const products = new Map(held.filter((h) => !taken.has(h.unit_id)).map((h) => [h.unit_id as string, (Array.isArray(h.units) ? h.units[0] : h.units).product_id as string]));
  for (const p of products.values()) free.set(p, (free.get(p) ?? 0) + 1);
  return free;
}

/**
 * "Cancel this booking" before it is sent (owner, 26 Dec 2026): gear held by a checkout on this device is free for
 * others at once, not after the hold time. Only unfinished checkouts: a booking already sent is never touched, and the
 * database refuses it too. False when something could not be freed.
 */
export async function releaseOwnHolds(): Promise<boolean> {
  const db = createAdminClient();
  const done = await Promise.all((await ownHeldIds()).map((id) => db.rpc("move_booking", { p_booking: id, p_to: "expired", p_reason: "Cancelled by the customer before sending" })));
  for (const { error } of done) if (error) console.error("releaseOwnHolds failed:", error.message);
  return done.every((r) => !r.error);
}
