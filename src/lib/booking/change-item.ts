import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCatalogue } from "@/lib/catalogue/data";
import { getFeatures } from "@/lib/features";
import type { StaffSession } from "@/lib/auth";
import { freeAlertsSoon } from "@/lib/alerts";
import { staffDiscount } from "./breakdown";
import { ownTiers, settleOverpaid } from "./changes";
import { isOurProblem, priceAfterChange, type ChangeReason, type NewItem } from "./change-price";
import { cantAdd, freeUnits } from "./pickup-changes";
import { findCoupon, getBookingSettings } from "./quote";
import { savedCoupon, savedKits, type RepriceRules } from "./reprice";
import { advanceAmount, type AdvanceRule } from "./rules";
import { loadBooking, type BookingView } from "./service";

/*
 * Change one item of a booking for different gear (owner, 26 Dec 2026): for example the only camera of
 * its kind was lost. Same booking, same dates, until it is collected. The item keeps its place on the
 * booking and gets the new gear; its reservation moves to the new unit in one step, which the database
 * refuses when that unit is already booked. The new unit still has to be scanned at pickup.
 */

/** Total rental after the change. `asked` is null for an item in a kit. */
export type ItemChoice = { id: string; name: string; words: string; free: number; sameType: boolean; ours: number; asked: number | null };
export type ChoicesResult = { ok: true; now: number; inKit: boolean; gear: ItemChoice[] } | { ok: false; error: "not_ready" | "past" | "failed" };
export type ChangeItemResult = { ok: true; name: string; fee: number } | { ok: false; error: "not_ready" | "past" | "unavailable" | "price" | "changed" | "kit" | "failed" };

async function rulesFor(b: BookingView): Promise<RepriceRules> {
  const saved = savedCoupon(b);
  const [s, own, found] = await Promise.all([
    getBookingSettings(),
    ownTiers(b.items.map((i) => i.productId), savedKits(b).map((k) => k.kit_id)),
    saved && !saved.kind ? findCoupon(saved.code) : null,
  ]);
  return { shop: Array.isArray(b.priceSnapshot.discounts) ? b.priceSnapshot.discounts : s.discounts, own, coupon: found?.coupon ?? null, staffDiscount: staffDiscount(b) };
}

/** Gear that is free for this booking's dates at its place, with the new total for each. Same type first. */
export async function itemChoices(b: BookingView, itemId: string): Promise<ChoicesResult> {
  const no = cantAdd(b);
  if (no) return { ok: false, error: no };
  const old = b.items.find((i) => i.id === itemId);
  if (!old) return { ok: false, error: "failed" };
  const [{ products }, free, rules, features] = await Promise.all([getCatalogue(), freeUnits(b), rulesFor(b), getFeatures()]);
  const type = products.find((p) => p.id === old.productId)?.categorySlug;
  const count = new Map<string, number>();
  for (const u of free) count.set(u.product_id, (count.get(u.product_id) ?? 0) + 1);
  const gear = products
    // Another unit of the same gear is "Swap unit".
    .filter((p) => count.has(p.id) && p.id !== old.productId)
    .map((p) => {
      const next: NewItem = { productId: p.id, name: p.name, dailyPrice: p.dailyPrice, deposit: features.deposits ? p.deposit : 0, tiers: p.discountTiers };
      return {
        id: p.id,
        name: p.name,
        words: [p.brandName, ...p.searchTerms].filter(Boolean).join(" "),
        free: count.get(p.id)!,
        sameType: p.categorySlug === type,
        ours: priceAfterChange(b, itemId, next, true, rules)!.fee,
        asked: priceAfterChange(b, itemId, next, false, rules)?.fee ?? null,
      };
    })
    .sort((x, y) => Number(y.sameType) - Number(x.sameType) || x.name.localeCompare(y.name));
  return { ok: true, now: b.rentalFee, inKit: Boolean(old.kitId), gear };
}

/** `expected`: the total staff saw. A price that changed meanwhile is shown again, never charged silently. */
export async function changeItem(code: string, me: StaffSession, itemId: string, productId: string, reason: ChangeReason, expected: number): Promise<ChangeItemResult> {
  const db = createAdminClient();
  // Read first: if anything on the booking changes after this, the save below does nothing.
  const { data: version } = await db.from("bookings").select("updated_at").eq("code", code).maybeSingle();
  const b = version ? await loadBooking(code) : null;
  if (!b || !version) return { ok: false, error: "failed" };
  const no = cantAdd(b);
  if (no) return { ok: false, error: no };
  const old = b.items.find((i) => i.id === itemId);
  if (!old?.unitId) return { ok: false, error: "failed" };
  // Tapped twice: it is on the booking already.
  if (old.productId === productId) return { ok: false, error: "changed" };
  const ours = isOurProblem(reason);
  if (old.kitId && !ours) return { ok: false, error: "kit" };

  const [{ products }, free, rules, features] = await Promise.all([getCatalogue(), freeUnits(b, productId), rulesFor(b), getFeatures()]);
  const p = products.find((x) => x.id === productId);
  if (!p || !free.length) return { ok: false, error: "unavailable" };
  const price = priceAfterChange(b, itemId, { productId, name: p.name, dailyPrice: p.dailyPrice, deposit: features.deposits ? p.deposit : 0, tiers: p.discountTiers }, ours, rules)!;
  if (price.fee !== expected) return { ok: false, error: "price" };

  // 1. The reservation moves to the new unit, or the next free one if somebody takes it at this moment.
  let unit: string | null = null;
  for (const u of free.slice(0, 5)) {
    const { data, error } = await db.from("unit_reservations").update({ unit_id: u.id }).eq("booking_item_id", itemId).eq("unit_id", old.unitId).eq("active", true).select("id");
    if (error?.code === "23P01") continue;
    if (error) return { ok: false, error: "failed" };
    if (!data.length) return { ok: false, error: "changed" };
    unit = u.id;
    break;
  }
  if (!unit) return { ok: false, error: "unavailable" };
  const undo = async () => {
    const { error } = await db.from("unit_reservations").update({ unit_id: old.unitId }).eq("booking_item_id", itemId).eq("unit_id", unit).eq("active", true);
    if (error) console.error("changeItem: could not put the old unit back on", code, error.message);
  };

  // 2. The new total, only if nothing else happened to the booking meanwhile (picked up, cancelled, changed).
  const { detail } = price;
  const coupon = savedCoupon(b);
  const before = { rental_fee: b.rentalFee, deposit_total: b.depositTotal, advance_amount: b.advance, coupon_discount: b.coupon?.amount ?? 0, discount_amount: b.discount, discount_reason: b.discountReason, price_snapshot: b.priceSnapshot };
  const { data: saved, error } = await db
    .from("bookings")
    .update({
      rental_fee: price.fee,
      deposit_total: Math.max(0, b.depositTotal - old.deposit + price.item.deposit),
      ...(b.advance > 0 && !b.payments.length ? { advance_amount: advanceAmount(price.fee, (b.priceSnapshot.advance_rule as AdvanceRule | undefined) ?? { percent: 100, round_up_to: 1 }) } : {}),
      ...(detail
        ? {
            coupon_discount: detail.coupon,
            discount_amount: detail.discount,
            discount_reason: detail.staff > 0 ? b.discountReason : detail.discount > 0 ? "Long-rental discount" : null,
            price_snapshot: { ...b.priceSnapshot, lines: detail.lines, kits: detail.kits, ...(coupon ? { coupon: { ...coupon, amount: detail.coupon } } : {}) },
          }
        : {}),
    })
    .eq("id", b.id)
    .eq("status", "confirmed")
    .eq("updated_at", version.updated_at)
    .select("id");
  if (error || !saved.length) {
    await undo();
    return { ok: false, error: error ? "failed" : "changed" };
  }

  // 3. The item itself, and the other lines when a coupon rule moved their price too.
  const { error: itemError } = await db.from("booking_items").update({ product_id: productId, unit_id: unit, daily_price: price.item.dailyPrice, deposit: price.item.deposit, line_total: price.item.lineTotal }).eq("id", itemId);
  if (itemError) {
    await Promise.all([undo(), db.from("bookings").update(before).eq("id", b.id)]);
    return { ok: false, error: "failed" };
  }
  const others = b.items.filter((i) => i.id !== itemId && detail?.items.has(i.id) && detail.items.get(i.id) !== i.lineTotal);
  const lines = await Promise.all(others.map((i) => db.from("booking_items").update({ line_total: detail!.items.get(i.id) }).eq("id", i.id)));
  // The total is right already; without these the pages show it as one line.
  for (const r of lines) if (r.error) console.error("Price details not saved:", r.error.message);

  await db.from("audit_log").insert({ actor_id: me.userId, action: "booking.change_item", entity: "bookings", entity_id: code, details: { reason, from: { product: old.name, unit: old.unitId, fee: b.rentalFee }, to: { product: p.name, unit, fee: price.fee } } });
  await settleOverpaid(code, me.userId);
  freeAlertsSoon([old.productId]);
  return { ok: true, name: p.name, fee: price.fee };
}
