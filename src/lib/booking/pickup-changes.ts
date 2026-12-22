import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { rentalPrice } from "@/lib/pricing";
import { getBookingSettings } from "./quote";
import { priceForDates } from "./changes";
import type { BookingView } from "./service";
import { getFeatures } from "@/lib/features";
import type { StaffSession } from "@/lib/auth";

/*
 * Extra gear at the pickup counter (owner request, 20 Dec 2026): staff scan the extra item and that
 * exact unit is added. The price is worked out here, on the server, with the discounts frozen on
 * the booking; the database reserves the unit and stops double booking (public.add_pickup_unit).
 */

/** Rental for one more item over this booking's days, with the booking's own discounts. */
export async function extraPrice(b: BookingView, daily: number) {
  const s = await getBookingSettings();
  const tiers = Array.isArray(b.priceSnapshot.discounts) ? b.priceSnapshot.discounts : s.discounts;
  const { days } = await priceForDates(b, new Date(b.pickupAt), new Date(b.returnAt));
  return { days, line: rentalPrice(daily, days, tiers).total };
}

export type ChangeResult = { ok: true; itemId: string; name: string; line: number; deposit: number } | { ok: false; error: "not_ready" | "unavailable" | "not_rentable" | "scanned" | "not_found" | "failed" };

export async function addScannedUnit(b: BookingView, me: StaffSession, unitId: string): Promise<ChangeResult> {
  if (b.status !== "confirmed") return { ok: false, error: "not_ready" };
  const db = createAdminClient();
  const { data: u } = await db.from("units").select("id, products (id, name, daily_price, deposit, archived_at)").eq("id", unitId).maybeSingle();
  const p = Array.isArray(u?.products) ? u.products[0] : u?.products;
  if (!u || !p || p.archived_at) return { ok: false, error: "not_rentable" };
  const { line, days } = await extraPrice(b, p.daily_price);
  // Deposits switched off: gear added at the counter carries no deposit either.
  const deposit = (await getFeatures()).deposits ? p.deposit : 0;
  const { data: itemId, error } = await db.rpc("add_pickup_unit", { p_booking: b.id, p_unit: u.id, p_daily: p.daily_price, p_deposit: deposit, p_line: line, p_by: me.userId });
  if (error || !itemId) {
    const m = error?.message ?? "";
    return { ok: false, error: /unavailable/.test(m) ? "unavailable" : /not_rentable/.test(m) ? "not_rentable" : /not_allowed/.test(m) ? "not_ready" : "failed" };
  }
  await db.from("audit_log").insert({ actor_id: me.userId, action: "pickup.add_item", entity: "bookings", entity_id: b.code, details: { product: p.name, unit: u.id, days, rental: line, deposit } });
  return { ok: true, itemId: itemId as string, name: p.name, line, deposit };
}

export async function removePickupItem(b: BookingView, me: StaffSession, itemId: string): Promise<{ ok: true } | { ok: false; error: "not_ready" | "scanned" | "not_found" | "failed" }> {
  if (b.status !== "confirmed") return { ok: false, error: "not_ready" };
  const item = b.items.find((i) => i.id === itemId);
  if (!item) return { ok: false, error: "not_found" };
  const db = createAdminClient();
  const { error } = await db.rpc("remove_pickup_item", { p_item: itemId, p_by: me.userId });
  if (error) return { ok: false, error: /scanned/.test(error.message) ? "scanned" : "failed" };
  await db.from("audit_log").insert({ actor_id: me.userId, action: "pickup.remove_item", entity: "bookings", entity_id: b.code, details: { product: item.name, rental: item.lineTotal, deposit: item.deposit } });
  return { ok: true };
}
