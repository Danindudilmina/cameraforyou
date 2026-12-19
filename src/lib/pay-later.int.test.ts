/*
 * Pay at pickup (owner decision, 19 Dec 2026): a held booking moves straight to confirmed with
 * nothing paid, and its gear is then reserved as a rental (not a hold that runs out). The pay-now
 * amount is the whole rental fee (advance setting 100%). One DEMO booking is made and removed.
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
const day = addDays(colomboDateKey(new Date()), 60);

afterAll(async () => {
  await db.from("bookings").delete().eq("id", bookingId).eq("is_demo", true);
});

describe("pay at pickup", () => {
  it("the pay-now amount is the whole rental (advance 100%)", async () => {
    const { data } = await db.from("settings").select("value").eq("key", "advance").single();
    expect((data!.value as { percent: number }).percent).toBe(100);
  });

  it("held -> confirmed reserves the gear as a rental with nothing paid", async () => {
    const { data: products } = await db.from("products").select("id, daily_price, deposit, units (active, archived_at, condition)").eq("is_demo", true);
    const product = (products ?? []).find((p) => p.units.some((u) => u.active && !u.archived_at && u.condition !== "retired"))!;
    const { data: loc } = await db.from("locations").select("id").eq("slug", "moratuwa").single();
    const { data: c } = await db.from("customers").upsert({ full_name: "Pay Later Tester (DEMO)", phone: "+94770000004", email: "pay-later-test@example.invalid", is_demo: true }, { onConflict: "email" }).select("id").single();
    const fee = product.daily_price * 2;
    const { error } = await db.rpc("create_held_booking", {
      p_booking_id: bookingId,
      p_token_hash: createHash("sha256").update(randomUUID()).digest("hex"),
      p_customer: c!.id,
      p_location: loc!.id,
      p_pickup: new Date(`${day}T10:00:00+05:30`).toISOString(),
      p_return: new Date(`${addDays(day, 2)}T10:00:00+05:30`).toISOString(),
      p_items: [{ product_id: product.id, daily_price: product.daily_price, deposit: product.deposit, line_total: fee }],
      p_money: { charged_days: 2, rental_fee: fee, advance_amount: fee, deposit_total: product.deposit },
      p_hold_until: new Date(Date.now() + 20 * 60_000).toISOString(),
      p_is_demo: true,
    });
    expect(error).toBeNull();

    await db.from("bookings").update({ advance_amount: 0 }).eq("id", bookingId);
    const moved = await db.rpc("move_booking", { p_booking: bookingId, p_to: "confirmed", p_reason: "Pays at pickup" });
    expect(moved.error).toBeNull();

    const { data: b } = await db.from("bookings").select("status, advance_amount, hold_expires_at").eq("id", bookingId).single();
    expect(b).toMatchObject({ status: "confirmed", advance_amount: 0, hold_expires_at: null });
    const { data: r } = await db.from("unit_reservations").select("kind, expires_at").eq("booking_id", bookingId).eq("active", true);
    expect(r).toHaveLength(1);
    expect(r![0]).toMatchObject({ kind: "rental", expires_at: null });
  });
});
