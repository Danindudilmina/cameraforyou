// Spec section 8: "20 people try to book the last unit at the same moment, and exactly one succeeds."
// Runs against the real database using a DEMO product, then removes everything it made.
// Usage: npm run test:race
import { createClient } from "@supabase/supabase-js";
import { createHash, randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Missing Supabase settings in .env.local");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });
const PEOPLE = 20;

async function main() {
  // A demo product with exactly one rentable unit.
  const { data: products, error } = await db
    .from("products")
    .select("id, name, daily_price, deposit, units (id, active, archived_at, condition)")
    .eq("is_demo", true);
  if (error) throw error;
  const product = products.find(
    (p) => p.units.filter((u) => u.active && !u.archived_at && !["retired", "needs_repair"].includes(u.condition)).length === 1,
  );
  if (!product) throw new Error("No demo product with exactly one unit. Run npm run demo:add first.");
  const { data: loc } = await db.from("locations").select("id").eq("slug", "moratuwa").single();

  const { data: customer, error: ce } = await db
    .from("customers")
    .upsert({ full_name: "Race Test (DEMO)", phone: "+94770000000", email: "race-test@example.invalid", is_demo: true }, { onConflict: "email" })
    .select("id")
    .single();
  if (ce) throw ce;

  // 75 days ahead, 10:00 to 10:00 Colombo time: far from the demo blocks.
  const day = new Date(Date.now() + 75 * 86400000).toISOString().slice(0, 10);
  const pickup = new Date(`${day}T10:00:00+05:30`);
  const ret = new Date(pickup.getTime() + 86400000);
  const holdUntil = new Date(Date.now() + 20 * 60000).toISOString();

  const attempts = Array.from({ length: PEOPLE }, () => {
    const id = randomUUID();
    return db
      .rpc("create_held_booking", {
        p_booking_id: id,
        p_token_hash: createHash("sha256").update(randomUUID()).digest("hex"),
        p_customer: customer.id,
        p_location: loc.id,
        p_pickup: pickup.toISOString(),
        p_return: ret.toISOString(),
        p_items: [{ product_id: product.id, daily_price: product.daily_price, deposit: product.deposit, line_total: product.daily_price }],
        p_money: { charged_days: 1, rental_fee: product.daily_price, advance_amount: 100, deposit_total: product.deposit },
        p_hold_until: holdUntil,
        p_is_demo: true,
      })
      .then((r) => ({ id, ...r }));
  });
  const results = await Promise.all(attempts);
  const won = results.filter((r) => !r.error);
  const unavailable = results.filter((r) => r.error?.message === "unavailable");
  const other = results.filter((r) => r.error && r.error.message !== "unavailable");

  // Tidy up everything this test made.
  await db.from("bookings").delete().eq("customer_id", customer.id).eq("is_demo", true);
  await db.from("customers").delete().eq("id", customer.id);

  console.log(`Product: ${product.name}, 1 unit, ${PEOPLE} people at once`);
  console.log(`Booked: ${won.length}${won[0] ? ` (${won[0].data})` : ""}. Told "not available": ${unavailable.length}. Other errors: ${other.length}`);
  for (const o of other) console.log("  ", o.error.message);
  if (won.length === 1 && unavailable.length === PEOPLE - 1) {
    console.log("PASS: exactly one booking succeeded.");
  } else {
    console.log("FAIL");
    process.exit(1);
  }
}
main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
