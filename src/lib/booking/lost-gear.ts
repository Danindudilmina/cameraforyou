import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { ownerEmail, sendEmail } from "@/lib/messages/send";
import { ownerEmails } from "@/lib/messages/templates";
import { formatDayTime } from "@/lib/format";
import { siteUrl } from "./token";
import { facts, loadBooking } from "./service";
import { displayPhone } from "./rules";

/** Booked, not collected yet: another unit can still be given. */
export const NOT_COLLECTED = ["awaiting_review", "awaiting_payment", "payment_review", "confirmed"];

/**
 * A unit was reported lost while people are still waiting for it: an alert for each of those bookings
 * (email and the bell). Today lists them too, for as long as the lost unit is on the booking. Never throws.
 */
export async function alertLostBooked(unitId: string): Promise<void> {
  try {
    const { data, error } = await createAdminClient().from("booking_items").select("bookings!inner (code, status), units!inner (short_code), products (name)").eq("unit_id", unitId).in("bookings.status", NOT_COLLECTED);
    if (error) throw new Error(error.message);
    for (const i of data ?? []) {
      const one = <T>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v);
      const b = await loadBooking(one(i.bookings)!.code);
      if (!b) continue;
      const v = { customer: b.customer.fullName, phone: displayPhone(b.customer.phone), item: one(i.products)?.name ?? "", unit: one(i.units)?.short_code ?? "", when: formatDayTime(new Date(b.pickupAt)) };
      await sendEmail({ ...ownerEmails.lostBooked({ ...facts(b), link: `${siteUrl()}/admin/bookings/${b.code}` }, v), template: "owner_lost_booked", to: ownerEmail(), bookingId: b.id });
    }
  } catch (e) {
    console.error("alertLostBooked failed:", e instanceof Error ? e.message : e);
  }
}
