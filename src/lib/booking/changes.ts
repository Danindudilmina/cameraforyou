import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { chargedDays } from "@/lib/rental-days";
import type { DiscountTier } from "@/lib/pricing";
import { findCoupon, getBookingSettings } from "./quote";
import { staffDiscount } from "./breakdown";
import { reprice, savedCoupon, savedKits, savedLines, type Repriced } from "./reprice";
import { advanceAmount, type AdvanceRule } from "./rules";
import { loadBooking, type BookingView } from "./service";
import { givenBack, isOverpaidRefund, notReceived } from "./counter";
import { alreadyThere, stableId } from "@/lib/stable-id";

/*
 * Date changes and extensions use the prices, discounts and grace period frozen on the booking,
 * and the same availability check as checkout (the database makes the final check).
 */

/** Own long-rental discounts of the products and kits on the booking, as they are today (by id). */
export async function ownTiers(products: string[], kits: string[] = []): Promise<Map<string, DiscountTier[] | null>> {
  const db = createAdminClient();
  const read = async (table: "products" | "kits", ids: string[]) => {
    if (!ids.length) return [];
    const { data, error } = await db.from(table).select("id, discount_tiers").in("id", [...new Set(ids)]);
    if (error) throw new Error(error.message);
    return data.map((r) => [r.id as string, (r.discount_tiers as DiscountTier[] | null) ?? null] as const);
  };
  return new Map((await Promise.all([read("products", products), read("kits", kits)])).flat());
}

export async function priceForDates(b: BookingView, pickup: Date, ret: Date): Promise<{ days: number; fee: number; change: Repriced | null }> {
  const s = await getBookingSettings();
  const grace = typeof b.priceSnapshot.grace_hours === "number" ? b.priceSnapshot.grace_hours : s.graceHours;
  const days = chargedDays(pickup, ret, grace);
  // The same number of days costs what was agreed.
  if (days === b.chargedDays) return { days, fee: b.rentalFee, change: null };
  const saved = savedCoupon(b);
  // Bookings made before 26 Dec 2026 do not have these saved, so today's are used for them.
  const complete = [...savedLines(b), ...savedKits(b)].every((l) => "tiers" in l) && !b.items.some((i) => i.addedAtPickup);
  const [own, found] = await Promise.all([
    complete ? new Map<string, DiscountTier[] | null>() : ownTiers(b.items.map((i) => i.productId), savedKits(b).map((k) => k.kit_id)),
    saved && !saved.kind ? findCoupon(saved.code) : null,
  ]);
  const shop = Array.isArray(b.priceSnapshot.discounts) ? b.priceSnapshot.discounts : s.discounts;
  const change = reprice(b, days, { shop, own, coupon: found?.coupon ?? null, staffDiscount: staffDiscount(b) });
  return { days, fee: change.fee, change };
}

/** Moves the booking to new dates at its new price. The database checks that every unit is free. */
export async function applyDates(b: BookingView, pickup: Date, ret: Date, by: { userId: string; reason: string }): Promise<{ ok: true; days: number; fee: number } | { ok: false; error: string; clash?: string }> {
  const db = createAdminClient();
  const { days, fee, change } = await priceForDates(b, pickup, ret);
  const { error } = await db.rpc("change_booking_dates", {
    p_booking: b.id,
    p_pickup: pickup.toISOString(),
    p_return: ret.toISOString(),
    p_days: days,
    p_rental_fee: fee,
    p_by: by.userId,
    p_reason: by.reason,
  });
  if (error) return { ok: false, error: error.message, clash: error.message === "unavailable" ? (error.details ?? "") : undefined };
  if (change) {
    // What the price is made of, so every page still adds up to the new total. The database has just
    // added this change to the saved prices: read them again rather than writing over it.
    const { data: now } = await db.from("bookings").select("price_snapshot").eq("id", b.id).single();
    const coupon = savedCoupon(b);
    const { error: e } = await db
      .from("bookings")
      .update({
        coupon_discount: change.coupon,
        discount_amount: change.discount,
        discount_reason: change.staff > 0 ? b.discountReason : change.discount > 0 ? "Long-rental discount" : null,
        // The amount asked for a booking that is still to be paid.
        ...(b.advance > 0 && !b.payments.length ? { advance_amount: advanceAmount(fee, (b.priceSnapshot.advance_rule as AdvanceRule | undefined) ?? { percent: 100, round_up_to: 1 }) } : {}),
        price_snapshot: { ...((now?.price_snapshot ?? b.priceSnapshot) as object), lines: change.lines, kits: change.kits, ...(coupon ? { coupon: { ...coupon, amount: change.coupon } } : {}) },
      })
      .eq("id", b.id);
    const results = await Promise.all([...change.items].map(([id, line]) => db.from("booking_items").update({ line_total: line }).eq("id", id)));
    // The total is right already; without these the pages show it as one line.
    const failed = e ?? results.find((r) => r.error)?.error;
    if (failed) console.error("Price details not saved:", failed.message);
  }
  await settleOverpaid(b.code, by.userId);
  return { ok: true, days, fee };
}

/**
 * Paid more than the rental costs now (a shorter booking): the difference waits to be sent back, like
 * any refund. Worked out again after each change, so an older one still waiting is replaced, never added to.
 */
export async function settleOverpaid(code: string, by: string): Promise<void> {
  const b = await loadBooking(code);
  if (!b) return;
  const db = createAdminClient();
  const waiting = b.payments.filter((p) => p.status === "pending" && isOverpaidRefund(p));
  const waitingSum = waiting.reduce((n, p) => n + p.amount, 0);
  const paid = b.payments.filter((p) => p.status === "confirmed" && (p.kind === "advance" || p.kind === "balance"));
  const net = paid.reduce((n, p) => n + p.amount, 0) - notReceived(b.payments) - givenBack(b.payments) + waitingSum;
  const over = Math.max(0, net - b.rentalFee);
  if (over === waitingSum) return;
  if (waiting.length) {
    const { error } = await db.from("payments").update({ status: "rejected", reviewed_by: by, reviewed_at: new Date().toISOString() }).in("id", waiting.map((p) => p.id)).eq("status", "pending");
    if (error) throw new Error(error.message);
  }
  if (!over) return;
  const { error } = await db.from("payments").insert({
    id: stableId(b.id, "refund", "overpaid", b.payments.length),
    booking_id: b.id,
    customer_id: b.customer.id,
    kind: "refund",
    method: "bank_transfer",
    amount: over,
    status: "pending",
    reference: b.code,
    corrects_payment_id: paid.sort((x, y) => y.amount - x.amount)[0].id,
    note: "Paid more than the rental costs after a change",
    recorded_by: by,
  });
  if (error && !alreadyThere(error)) throw new Error(error.message);
}

/** Is every unit on the booking free for the new time? Returns the booking (or block) in the way. */
export async function clashFor(b: BookingView, pickup: Date, ret: Date): Promise<string | null> {
  const s = await getBookingSettings();
  const units = b.items.map((i) => i.unitId).filter((u): u is string => Boolean(u));
  if (!units.length) return null;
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
