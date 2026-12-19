/*
 * Bank slip (owner decision, 20 Dec 2026): uploading a slip confirms the booking at once and the
 * gear is reserved as a rental, while the slip payment stays "pending" (not counted as paid) until
 * staff check it. One DEMO booking is made and removed.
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
  await db.from("payments").delete().eq("booking_id", bookingId);
  await db.from("bookings").delete().eq("id", bookingId).eq("is_demo", true);
});

describe("slip upload confirms the booking", () => {
  it("awaiting_payment -> confirmed reserves the gear; the slip stays pending", async () => {
    const { data: products } = await db.from("products").select("id, daily_price, deposit, units (active, archived_at, condition)").eq("is_demo", true);
    const product = (products ?? []).find((p) => p.units.some((u) => u.active && !u.archived_at && u.condition !== "retired"))!;
    const { data: loc } = await db.from("locations").select("id").eq("slug", "moratuwa").single();
    const { data: c } = await db
      .from("customers")
      .upsert({ full_name: "Slip Tester (DEMO)", phone: "+94770000005", email: "slip-test@example.invalid", is_demo: true }, { onConflict: "email" })
      .select("id")
      .single();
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
    expect((await db.rpc("move_booking", { p_booking: bookingId, p_to: "awaiting_payment" })).error).toBeNull();

    // What recordSlip does: a pending payment, then straight to confirmed.
    const { error: pe } = await db
      .from("payments")
      .insert({
        booking_id: bookingId,
        customer_id: c!.id,
        kind: "advance",
        method: "bank_transfer",
        amount: fee,
        status: "pending",
        reference: "TEST",
        slip_path: `${bookingId}/slip.jpg`,
      });
    expect(pe).toBeNull();
    const moved = await db.rpc("move_booking", { p_booking: bookingId, p_to: "confirmed", p_reason: "Slip uploaded, not checked yet" });
    expect(moved.error).toBeNull();

    const { data: b } = await db.from("bookings").select("status, hold_expires_at").eq("id", bookingId).single();
    expect(b).toMatchObject({ status: "confirmed", hold_expires_at: null });
    const { data: r } = await db.from("unit_reservations").select("kind, expires_at").eq("booking_id", bookingId).eq("active", true);
    expect(r).toHaveLength(1);
    expect(r![0]).toMatchObject({ kind: "rental", expires_at: null });
    const { data: p } = await db.from("payments").select("status").eq("booking_id", bookingId);
    expect(p).toEqual([{ status: "pending" }]);
  });
});
