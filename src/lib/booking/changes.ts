import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { chargedDays } from "@/lib/rental-days";
import { getBookingSettings } from "./quote";
import { feeForDays } from "./counter";
import type { BookingView } from "./service";

/*
 * Date changes and extensions use the prices, discounts and grace period frozen on the booking,
 * and the same availability check as checkout (the database makes the final check).
 */

export async function priceForDates(b: BookingView, pickup: Date, ret: Date) {
  const s = await getBookingSettings();
  const grace = typeof b.priceSnapshot.grace_hours === "number" ? b.priceSnapshot.grace_hours : s.graceHours;
  const tiers = Array.isArray(b.priceSnapshot.discounts) ? b.priceSnapshot.discounts : s.discounts;
  const days = chargedDays(pickup, ret, grace);
  return { days, fee: feeForDays(b.items.map((i) => i.dailyPrice), days, tiers) };
}

/** Is every unit on the booking free for the new time? Returns the booking (or block) in the way. */
export async function clashFor(b: BookingView, pickup: Date, ret: Date): Promise<string | null> {
  const s = await getBookingSettings();
  const units = b.items.map((i) => i.unitId).filter((u): u is string => Boolean(u));
  if (!units.length) return null;
  if (s.sharedStock) {
    // Shared gear: the database also looks at the time to carry it between places.
    const { data, error } = await createAdminClient().rpc("booking_clash", { p_booking: b.id, p_pickup: pickup.toISOString(), p_return: ret.toISOString() });
    if (error) throw new Error(error.message);
    return (data as string | null) ?? null;
  }
  const end = new Date(ret.getTime() + s.prepGapHours * 3_600_000);
  const { data } = await createAdminClient()
    .from("unit_reservations")
    .select("kind, booking_id, bookings (code)")
    .in("unit_id", units)
    .eq("active", true)
    .overlaps("period", `[${pickup.toISOString()},${end.toISOString()})`);
  const other = (data ?? []).find((r) => r.booking_id !== b.id);
  if (!other) return null;
  const code = Array.isArray(other.bookings) ? other.bookings[0]?.code : (other.bookings as { code: string } | null)?.code;
  return code ?? other.kind;
}
