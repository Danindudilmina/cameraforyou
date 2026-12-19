import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { rentalPrice } from "@/lib/pricing";
import { getBookingSettings } from "./quote";
import { priceForDates } from "./changes";
import type { BookingView } from "./service";
import type { StaffSession } from "@/lib/auth";

/*
 * Extra gear at the pickup counter (owner request, 20 Dec 2026). The price is worked out here, on
 * the server, with the discounts frozen on the booking; the database picks a free unit and stops
 * double booking (public.add_pickup_item).
 */

export type ExtraOption = { productId: string; name: string; daily: number; deposit: number; line: number; free: number };

async function priceFor(b: BookingView, daily: number) {
  const s = await getBookingSettings();
  const tiers = Array.isArray(b.priceSnapshot.discounts) ? b.priceSnapshot.discounts : s.discounts;
  const { days } = await priceForDates(b, new Date(b.pickupAt), new Date(b.returnAt));
  return { days, line: rentalPrice(daily, days, tiers).total };
}

/** Gear at this booking's place with at least one unit free for the whole booking (plus prep time). */
export async function extraGearOptions(b: BookingView): Promise<{ days: number; options: ExtraOption[] }> {
  const db = createAdminClient();
  const s = await getBookingSettings();
  const from = new Date(b.pickupAt);
  const to = new Date(new Date(b.returnAt).getTime() + s.prepGapHours * 3_600_000);
  const { data: loc } = await db.from("locations").select("id").eq("slug", b.location.slug).single();
  if (!loc) return { days: 0, options: [] };
  const { data: units } = await db
    .from("units")
    .select("id, condition, products!inner (id, name, daily_price, deposit, archived_at)")
    .eq("location_id", loc.id)
    .eq("active", true)
    .is("archived_at", null)
    .not("condition", "in", "(retired,needs_repair)");
  const ids = (units ?? []).map((u) => u.id);
  const { data: busy } = ids.length
    ? await db.from("unit_reservations").select("unit_id").in("unit_id", ids).eq("active", true).overlaps("period", `[${from.toISOString()},${to.toISOString()})`)
    : { data: [] };
  const taken = new Set((busy ?? []).map((r) => r.unit_id));

  const byProduct = new Map<string, { name: string; daily: number; deposit: number; free: number }>();
  for (const u of units ?? []) {
    const p = Array.isArray(u.products) ? u.products[0] : u.products;
    if (!p || p.archived_at) continue;
    const row = byProduct.get(p.id) ?? { name: p.name, daily: p.daily_price, deposit: p.deposit, free: 0 };
    if (!taken.has(u.id)) row.free += 1;
    byProduct.set(p.id, row);
  }
  const { days } = await priceFor(b, 1);
  const options = await Promise.all(
    [...byProduct.entries()]
      .filter(([, r]) => r.free > 0)
      .map(async ([productId, r]) => ({ productId, ...r, line: (await priceFor(b, r.daily)).line })),
  );
  return { days, options: options.sort((a, z) => a.name.localeCompare(z.name)) };
}

export type ChangeResult = { ok: true } | { ok: false; error: "not_ready" | "unavailable" | "scanned" | "not_found" | "failed" };

export async function addPickupItem(b: BookingView, me: StaffSession, productId: string): Promise<ChangeResult> {
  if (b.status !== "confirmed") return { ok: false, error: "not_ready" };
  const db = createAdminClient();
  const { data: p } = await db.from("products").select("id, name, daily_price, deposit, archived_at").eq("id", productId).maybeSingle();
  if (!p || p.archived_at) return { ok: false, error: "not_found" };
  const { line, days } = await priceFor(b, p.daily_price);
  const { error } = await db.rpc("add_pickup_item", { p_booking: b.id, p_product: p.id, p_daily: p.daily_price, p_deposit: p.deposit, p_line: line, p_by: me.userId });
  if (error) return { ok: false, error: /unavailable/.test(error.message) ? "unavailable" : /not_allowed/.test(error.message) ? "not_ready" : "failed" };
  await db.from("audit_log").insert({ actor_id: me.userId, action: "pickup.add_item", entity: "bookings", entity_id: b.code, details: { product: p.name, days, rental: line, deposit: p.deposit } });
  return { ok: true };
}

export async function removePickupItem(b: BookingView, me: StaffSession, itemId: string): Promise<ChangeResult> {
  if (b.status !== "confirmed") return { ok: false, error: "not_ready" };
  const item = b.items.find((i) => i.id === itemId);
  if (!item) return { ok: false, error: "not_found" };
  const db = createAdminClient();
  const { error } = await db.rpc("remove_pickup_item", { p_item: itemId, p_by: me.userId });
  if (error) return { ok: false, error: /scanned/.test(error.message) ? "scanned" : "failed" };
  await db.from("audit_log").insert({ actor_id: me.userId, action: "pickup.remove_item", entity: "bookings", entity_id: b.code, details: { product: item.name, rental: item.lineTotal, deposit: item.deposit } });
  return { ok: true };
}
