import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCatalogue } from "@/lib/catalogue/data";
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
  const { days, line } = await extraPrices(b);
  return { days, line: line(daily) };
}

/** The same for many items, reading the settings once. */
async function extraPrices(b: BookingView) {
  const s = await getBookingSettings();
  const tiers = Array.isArray(b.priceSnapshot.discounts) ? b.priceSnapshot.discounts : s.discounts;
  const { days } = await priceForDates(b, new Date(b.pickupAt), new Date(b.returnAt));
  return { days, line: (daily: number) => rentalPrice(daily, days, tiers).total };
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

/*
 * Add gear from the booking page (owner, 25 Dec 2026): the customer asks before collecting. Same booking,
 * same dates, a free unit is reserved at once. It isn't in staff hands yet, so it is still scanned at pickup.
 */

export type AddableGear = { id: string; name: string; words: string; line: number; free: number };
export type AddableResult = { ok: true; days: number; gear: AddableGear[] } | { ok: false; error: "not_ready" | "past" };

/** Units at the booking's place that are free for all of its days (and the prep time after). */
async function freeUnits(b: BookingView, productId?: string) {
  const db = createAdminClient();
  const { prepGapHours } = await getBookingSettings();
  const end = new Date(new Date(b.returnAt).getTime() + prepGapHours * 3_600_000).toISOString();
  let units = db
    .from("units")
    .select("id, product_id, locations!units_location_id_fkey!inner (slug)")
    .eq("locations.slug", b.location.slug)
    .eq("active", true)
    .is("archived_at", null)
    .is("lost_at", null)
    .not("condition", "in", "(retired,needs_repair)")
    .order("short_code");
  if (productId) units = units.eq("product_id", productId);
  const [{ data, error }, { data: busy, error: busyError }] = await Promise.all([
    units,
    db.from("unit_reservations").select("unit_id").eq("active", true).overlaps("period", `[${b.pickupAt},${end})`),
  ]);
  if (error || busyError) throw new Error((error ?? busyError)!.message);
  const taken = new Set((busy ?? []).map((r) => r.unit_id));
  return (data ?? []).filter((u) => !taken.has(u.id));
}

const cantAdd = (b: BookingView) => (b.status !== "confirmed" ? "not_ready" : new Date(b.returnAt) <= new Date() ? "past" : null);

export async function addableGear(b: BookingView): Promise<AddableResult> {
  const no = cantAdd(b);
  if (no) return { ok: false, error: no };
  const [{ products }, free, { days, line }] = await Promise.all([getCatalogue(), freeUnits(b), extraPrices(b)]);
  const count = new Map<string, number>();
  for (const u of free) count.set(u.product_id, (count.get(u.product_id) ?? 0) + 1);
  const gear = products
    .filter((p) => count.has(p.id))
    .map((p) => ({ id: p.id, name: p.name, words: [p.brandName, ...p.searchTerms].filter(Boolean).join(" "), line: line(p.dailyPrice), free: count.get(p.id)! }));
  return { ok: true, days, gear: gear.sort((x, y) => x.name.localeCompare(y.name)) };
}

export async function addGearBeforePickup(b: BookingView, me: StaffSession, productId: string): Promise<ChangeResult | { ok: false; error: "past" }> {
  const no = cantAdd(b);
  if (no) return { ok: false, error: no };
  // Someone may take a unit at the same moment: the database refuses it, and the next free one is tried.
  for (const u of (await freeUnits(b, productId)).slice(0, 5)) {
    const r = await addScannedUnit(b, me, u.id);
    if (r.ok || r.error !== "unavailable") return r;
  }
  return { ok: false, error: "unavailable" };
}
