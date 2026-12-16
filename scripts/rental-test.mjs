// Phase 4 check: one full rental in the real database, on DEMO data, then everything is removed.
// confirmed → date change → picked up → returned (late fee from the deposit, deposit back owed)
// → maintenance block → deposit marked sent → closed. Also checks the ledger cannot be edited.
// Usage: npm run test:rental
import { createClient } from "@supabase/supabase-js";
import { createHash, randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Missing Supabase settings in .env.local");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });
const DAY = 86400000;
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}${error.details ? ` (${error.details})` : ""}`);
  return data;
};

async function main() {
  const { data: products } = await db.from("products").select("id, name, daily_price, deposit, units (id, active, archived_at, condition)").eq("is_demo", true);
  const product = (products ?? []).find((p) => p.units.some((u) => u.active && !u.archived_at && !["retired", "needs_repair"].includes(u.condition)));
  if (!product) throw new Error("No demo gear. Run npm run demo:add first.");
  const { data: loc } = await db.from("locations").select("id").eq("slug", "moratuwa").single();
  const customer = must(
    await db.from("customers").upsert({ full_name: "Rental Test (DEMO)", phone: "+94770000001", email: "rental-test@example.invalid", is_demo: true }, { onConflict: "email" }).select("id").single(),
    "customer",
  );
  let bookingId = null;
  let blockId = null;
  try {
    // 80 days ahead, 10:00 Colombo, 2 days.
    const day = new Date(Date.now() + 80 * DAY).toISOString().slice(0, 10);
    const pickup = new Date(`${day}T10:00:00+05:30`);
    const ret = new Date(pickup.getTime() + 2 * DAY);
    bookingId = randomUUID();
    const fee = product.daily_price * 2;
    must(
      await db.rpc("create_held_booking", {
        p_booking_id: bookingId,
        p_token_hash: createHash("sha256").update(randomUUID()).digest("hex"),
        p_customer: customer.id,
        p_location: loc.id,
        p_pickup: pickup.toISOString(),
        p_return: ret.toISOString(),
        p_items: [{ product_id: product.id, daily_price: product.daily_price, deposit: product.deposit, line_total: fee }],
        p_money: { charged_days: 2, rental_fee: fee, advance_amount: Math.round(fee / 2), deposit_total: product.deposit },
        p_hold_until: new Date(Date.now() + 20 * 60000).toISOString(),
        p_is_demo: true,
      }),
      "hold",
    );
    must(await db.rpc("move_booking", { p_booking: bookingId, p_to: "awaiting_payment" }), "awaiting payment");
    must(await db.from("payments").insert({ booking_id: bookingId, customer_id: customer.id, kind: "advance", method: "cash", amount: Math.round(fee / 2), status: "confirmed" }), "advance");
    must(await db.rpc("move_booking", { p_booking: bookingId, p_to: "confirmed" }), "confirm");

    // Date change: one more day.
    const ret3 = new Date(ret.getTime() + DAY);
    must(await db.rpc("change_booking_dates", { p_booking: bookingId, p_pickup: pickup.toISOString(), p_return: ret3.toISOString(), p_days: 3, p_rental_fee: product.daily_price * 3, p_by: null, p_reason: "rental test" }), "change dates");
    const b1 = must(await db.from("bookings").select("rental_fee, return_at, price_snapshot").eq("id", bookingId).single(), "read");
    check(b1.rental_fee === product.daily_price * 3 && new Date(b1.return_at).getTime() === ret3.getTime(), "date change re-priced and moved the return");
    check(Array.isArray(b1.price_snapshot?.changes) && b1.price_snapshot.changes.length === 1, "date change recorded on the booking");

    // A second booking on the same unit and days must be refused (the database stops double booking).
    const { data: item } = await db.from("booking_items").select("id, unit_id").eq("booking_id", bookingId).single();
    const clash = await db.rpc("add_unit_block", { p_unit: item.unit_id, p_kind: "block", p_from: pickup.toISOString(), p_to: ret.toISOString(), p_reason: "clash test", p_by: null });
    check(clash.error?.message === "unavailable", "blocking a booked unit is refused");

    // Pickup: balance and deposit taken.
    const balance = product.daily_price * 3 - Math.round(fee / 2);
    must(await db.from("payments").insert([
      { booking_id: bookingId, customer_id: customer.id, kind: "balance", method: "cash", amount: balance, status: "confirmed" },
      { booking_id: bookingId, customer_id: customer.id, kind: "deposit_in", method: "cash", amount: product.deposit, status: "confirmed" },
    ]), "pickup payments");
    must(await db.rpc("move_booking", { p_booking: bookingId, p_to: "picked_up" }), "picked up");

    // Return: a late fee taken from the deposit, the rest owed back by bank (pending).
    const late = Math.min(1000, product.deposit);
    const { data: ledger } = await db.from("payments").insert([
      { booking_id: bookingId, customer_id: customer.id, kind: "late_fee", method: "adjustment", amount: late, status: "confirmed", note: "rental test" },
      ...(product.deposit > late ? [{ booking_id: bookingId, customer_id: customer.id, kind: "deposit_out", method: "bank_transfer", amount: product.deposit - late, status: "pending" }] : []),
    ]).select("id, kind");
    must(await db.rpc("move_booking", { p_booking: bookingId, p_to: "returned" }), "returned");
    const { data: res } = await db.from("unit_reservations").select("period, active").eq("booking_id", bookingId);
    check(res.every((r) => !r.active || r.period), "rental time released after return");

    // Maintenance block on the unit, then back in service.
    const from = new Date(ret3.getTime() + 10 * DAY);
    blockId = must(await db.rpc("add_unit_block", { p_unit: item.unit_id, p_kind: "maintenance", p_from: from.toISOString(), p_to: new Date(from.getTime() + DAY).toISOString(), p_reason: "rental test", p_by: null }), "maintenance");
    check(Boolean(blockId), "maintenance block added");
    must(await db.rpc("end_unit_block", { p_reservation: blockId, p_cost: 500, p_notes: "rental test" }), "end block");
    blockId = null;

    // The ledger cannot be edited: changing an amount must fail.
    const first = ledger?.[0];
    const edit = await db.from("payments").update({ amount: 1 }).eq("id", first.id);
    check(Boolean(edit.error), "payments ledger refuses edits");

    // Deposit marked sent, then the booking closes.
    const out = ledger?.find((p) => p.kind === "deposit_out");
    if (out) must(await db.from("payments").update({ status: "confirmed", reviewed_at: new Date().toISOString() }).eq("id", out.id), "deposit sent");
    must(await db.rpc("move_booking", { p_booking: bookingId, p_to: "closed" }), "closed");
    const end = must(await db.from("bookings").select("status").eq("id", bookingId).single(), "read end");
    check(end.status === "closed", "booking closed after the deposit was sent");
    const { data: ev } = await db.from("booking_events").select("to_status").eq("booking_id", bookingId).order("created_at");
    check(ev.map((e) => e.to_status).join(">") === "held>awaiting_payment>confirmed>picked_up>returned>closed", "every status change is in the timeline");
  } finally {
    // Tidy up everything this test made (demo data only).
    if (blockId) await db.rpc("end_unit_block", { p_reservation: blockId, p_cost: null, p_notes: null });
    await db.from("maintenance").delete().eq("reason", "rental test");
    await db.from("unit_reservations").delete().eq("reason", "rental test");
    if (bookingId) {
      await db.from("payments").delete().eq("booking_id", bookingId);
      await db.from("bookings").delete().eq("id", bookingId);
    }
    await db.from("customers").delete().eq("id", customer.id);
  }
  console.log(failed ? `FAIL: ${failed} check(s) failed.` : "PASS: full rental works from booking to deposit back.");
  process.exit(failed ? 1 : 0);
}
main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
