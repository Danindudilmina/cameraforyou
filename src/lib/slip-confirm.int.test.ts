/*
 * Bank slip (owner decisions, 20 and 23 Dec 2026): uploading a slip confirms the booking at once,
 * the gear is reserved as a rental and the slip counts as paid with no staff check. One DEMO booking is made and removed.
 * Run: npm run test:scan
 */
import { afterAll, describe, expect, it, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";

vi.mock("server-only", () => ({}));
const { createAdminClient } = await import("@/lib/supabase/admin");
const { addDays } = await import("@/lib/dates");
const { colomboDateKey } = await import("@/lib/format");
const { moneyState } = await import("@/lib/booking/counter");

const db = createAdminClient();
const bookingId = randomUUID();
const day = addDays(colomboDateKey(new Date()), 75);

afterAll(async () => {
  await db.from("payments").delete().eq("booking_id", bookingId);
  await db.from("bookings").delete().eq("id", bookingId).eq("is_demo", true);
});

describe("slip upload confirms the booking", () => {
  it("awaiting_payment -> confirmed reserves the gear; the slip counts as paid", async () => {
    const { data: products } = await db.from("products").select("id, daily_price, deposit, units (id, active, archived_at, condition, locations!units_location_id_fkey (slug))").eq("is_demo", true);
    // Free on the test's dates, whatever other test bookings there are.
    const { data: busy } = await db.from("unit_reservations").select("unit_id").eq("active", true).overlaps("period", `[${addDays(day, -1)}T00:00:00+05:30,${addDays(day, 4)}T00:00:00+05:30)`);
    const taken = new Set((busy ?? []).map((x) => x.unit_id));
    const place = (l: unknown) => ((Array.isArray(l) ? l[0] : l) as { slug: string } | null)?.slug;
    const product = (products ?? []).find((p) => p.units.some((u) => u.active && !u.archived_at && !["retired", "needs_repair"].includes(u.condition) && !taken.has(u.id) && place(u.locations) === "moratuwa"))!;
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

    // What recordSlip does: a pending payment, the booking confirmed, then the payment counted.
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
    const moved = await db.rpc("move_booking", { p_booking: bookingId, p_to: "confirmed", p_reason: "Paid by bank transfer, slip uploaded" });
    expect(moved.error).toBeNull();
    expect((await db.from("payments").update({ status: "confirmed" }).eq("booking_id", bookingId).eq("status", "pending")).error).toBeNull();

    const { data: b } = await db.from("bookings").select("status, hold_expires_at").eq("id", bookingId).single();
    expect(b).toMatchObject({ status: "confirmed", hold_expires_at: null });
    const { data: r } = await db.from("unit_reservations").select("kind, expires_at").eq("booking_id", bookingId).eq("active", true);
    expect(r).toHaveLength(1);
    expect(r![0]).toMatchObject({ kind: "rental", expires_at: null });
    const { data: p } = await db.from("payments").select("status").eq("booking_id", bookingId);
    expect(p).toEqual([{ status: "confirmed" }]);

    // "Money not found" (rejectSlip): a correcting entry, the slip entry itself stays as it was.
    const { data: slip } = await db.from("payments").select("id").eq("booking_id", bookingId).single();
    const fix = await db.from("payments").insert({ booking_id: bookingId, customer_id: c!.id, kind: "refund", method: "adjustment", amount: fee, status: "confirmed", reference: "TEST", corrects_payment_id: slip!.id });
    expect(fix.error).toBeNull();
    const { data: all } = await db.from("payments").select("kind, method, amount, status").eq("booking_id", bookingId);
    expect(moneyState(fee, all!)).toMatchObject({ rentalPaid: 0, rentalOwed: fee, owedBack: 0 });
  });
});
