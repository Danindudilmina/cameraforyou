/*
 * Extra gear at pickup (owner request, 20 Dec 2026): add_pickup_item reserves a free unit at the
 * booking's place as a rental and raises the rental fee and deposit; it refuses when no unit is
 * free; remove_pickup_item undoes it. One DEMO booking is made and removed.
 * Run: npm run test:scan
 */
import { afterAll, describe, expect, it, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";

vi.mock("server-only", () => ({}));
const { createAdminClient } = await import("@/lib/supabase/admin");
const { addDays } = await import("@/lib/dates");
const { colomboDateKey } = await import("@/lib/format");

const db = createAdminClient();
const bookingId = randomUUID();
const day = addDays(colomboDateKey(new Date()), 75);

afterAll(async () => {
  await db.from("bookings").delete().eq("id", bookingId).eq("is_demo", true);
});

describe("extra gear at pickup", () => {
  it("adds, refuses when nothing is free, and removes", async () => {
    const { data: loc } = await db.from("locations").select("id").eq("slug", "moratuwa").single();
    const { data: products } = await db
      .from("products")
      .select("id, daily_price, deposit, units (active, archived_at, condition, location_id)")
      .eq("is_demo", true);
    const usable = (products ?? []).filter((p) => p.units.filter((u) => u.active && !u.archived_at && !["retired", "needs_repair"].includes(u.condition) && u.location_id === loc!.id).length === 1);
    expect(usable.length).toBeGreaterThanOrEqual(2);
    const [main, extra] = usable;
    const { data: c } = await db.from("customers").upsert({ full_name: "Pickup Add Tester (DEMO)", phone: "+94770000005", email: "pickup-add-test@example.invalid", is_demo: true }, { onConflict: "email" }).select("id").single();
    const fee = main.daily_price * 2;
    const { error } = await db.rpc("create_held_booking", {
      p_booking_id: bookingId,
      p_token_hash: createHash("sha256").update(randomUUID()).digest("hex"),
      p_customer: c!.id,
      p_location: loc!.id,
      p_pickup: new Date(`${day}T10:00:00+05:30`).toISOString(),
      p_return: new Date(`${addDays(day, 2)}T10:00:00+05:30`).toISOString(),
      p_items: [{ product_id: main.id, daily_price: main.daily_price, deposit: main.deposit, line_total: fee }],
      p_money: { charged_days: 2, rental_fee: fee, advance_amount: 0, deposit_total: main.deposit },
      p_hold_until: new Date(Date.now() + 20 * 60_000).toISOString(),
      p_is_demo: true,
    });
    expect(error).toBeNull();

    // Not before the booking is confirmed.
    const early = await db.rpc("add_pickup_item", { p_booking: bookingId, p_product: extra.id, p_daily: extra.daily_price, p_deposit: extra.deposit, p_line: 100, p_by: null });
    expect(early.error?.message).toMatch(/not_allowed/);

    expect((await db.rpc("move_booking", { p_booking: bookingId, p_to: "confirmed", p_reason: "test" })).error).toBeNull();

    // "Added by" must be a real staff account: any owner or staff profile (only a label on this DEMO row).
    const { data: staff } = await db.from("profiles").select("id").in("role", ["owner", "staff"]).limit(1).single();
    const added = await db.rpc("add_pickup_item", { p_booking: bookingId, p_product: extra.id, p_daily: extra.daily_price, p_deposit: extra.deposit, p_line: extra.daily_price * 2, p_by: staff!.id });
    expect(added.error).toBeNull();

    let { data: b } = await db.from("bookings").select("rental_fee, deposit_total").eq("id", bookingId).single();
    expect(b).toEqual({ rental_fee: fee + extra.daily_price * 2, deposit_total: main.deposit + extra.deposit });
    const { data: r } = await db.from("unit_reservations").select("kind").eq("booking_item_id", added.data).eq("active", true);
    expect(r).toEqual([{ kind: "rental" }]);

    // The only unit of the main product is taken by this booking itself: nothing left to add.
    const none = await db.rpc("add_pickup_item", { p_booking: bookingId, p_product: main.id, p_daily: main.daily_price, p_deposit: main.deposit, p_line: 1, p_by: null });
    expect(none.error?.message).toMatch(/unavailable/);
    ({ data: b } = await db.from("bookings").select("rental_fee, deposit_total").eq("id", bookingId).single());
    expect(b!.rental_fee).toBe(fee + extra.daily_price * 2);

    // Only counter-added items can be removed.
    const { data: items } = await db.from("booking_items").select("id, product_id").eq("booking_id", bookingId);
    const original = items!.find((i) => i.product_id === main.id)!;
    expect((await db.rpc("remove_pickup_item", { p_item: original.id, p_by: null })).error?.message).toMatch(/not_allowed/);

    // The added one comes off again: totals back, gear free again.
    expect((await db.rpc("remove_pickup_item", { p_item: added.data, p_by: staff!.id })).error).toBeNull();
    ({ data: b } = await db.from("bookings").select("rental_fee, deposit_total").eq("id", bookingId).single());
    expect(b).toEqual({ rental_fee: fee, deposit_total: main.deposit });
    const { data: gone } = await db.from("unit_reservations").select("id").eq("booking_item_id", added.data);
    expect(gone).toEqual([]);
  });
});
