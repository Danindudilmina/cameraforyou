/*
 * Discount added by staff and taken off again (owner request, 25 Dec 2026), on one DEMO booking that
 * is removed after: the fee goes back exactly, twice does nothing more, and new dates keep it.
 */
import { afterAll, expect, it, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";

const me = { userId: "", email: "test@example.invalid", role: "owner", fullName: "Discount test", locationId: null };
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: () => {}, revalidatePath: () => {}, updateTag: () => {}, revalidateTag: () => {} }));
vi.mock("@/lib/auth", () => ({ requireStaff: async () => me }));
vi.mock("@/lib/messages/send", () => ({ sendEmail: async () => ({ ok: true }), ownerEmail: () => "owner@example.invalid", emailConfigured: () => false }));
vi.mock("@/lib/features", () => ({ getFeatures: async () => ({ deposits: false }) }));
const { createAdminClient } = await import("@/lib/supabase/admin");
const { loadBooking } = await import("@/lib/booking/service");
const { addDiscount, removeDiscount } = await import("@/app/admin/(app)/bookings/counter-actions");
const { priceForDates } = await import("@/lib/booking/changes");
const { addDays } = await import("@/lib/dates");
const { colomboDateKey } = await import("@/lib/format");

const db = createAdminClient();
const id = randomUUID();
let code = "";

afterAll(async () => {
  if (code) await db.from("audit_log").delete().eq("entity_id", code);
  await db.from("bookings").delete().eq("id", id).eq("is_demo", true);
  await db.from("customers").delete().eq("email", "discount-test@example.invalid").eq("is_demo", true);
});

it("adds a discount, keeps it for new dates, and takes it off again", async () => {
  const day = addDays(colomboDateKey(new Date()), 80);
  const at = (d: string) => new Date(`${d}T10:00:00+05:30`);
  const [{ data: owner }, { data: loc }, { data: busy }, { data: units }] = await Promise.all([
    db.from("profiles").select("id").eq("role", "owner").limit(1).single(),
    db.from("locations").select("id").eq("slug", "moratuwa").single(),
    db.from("unit_reservations").select("unit_id").eq("active", true).overlaps("period", `[${addDays(day, -1)}T00:00:00+05:30,${addDays(day, 4)}T00:00:00+05:30)`),
    db.from("units").select("id, product_id, location_id, products (daily_price)").eq("is_demo", true).eq("active", true).is("archived_at", null).not("condition", "in", "(retired,needs_repair)"),
  ]);
  me.userId = owner!.id;
  const taken = new Set((busy ?? []).map((x) => x.unit_id));
  const u = (units ?? []).find((x) => x.location_id === loc!.id && !taken.has(x.id))!;
  const daily = (Array.isArray(u.products) ? u.products[0] : u.products)!.daily_price as number;
  const fee = daily * 2;
  const { data: c } = await db.from("customers").upsert({ full_name: "Discount Tester (DEMO)", phone: "+94770000005", email: "discount-test@example.invalid", is_demo: true }, { onConflict: "email" }).select("id").single();
  const made = await db.rpc("create_held_booking", {
    p_booking_id: id,
    p_token_hash: createHash("sha256").update(randomUUID()).digest("hex"),
    p_customer: c!.id,
    p_location: loc!.id,
    p_pickup: at(day).toISOString(),
    p_return: at(addDays(day, 2)).toISOString(),
    p_items: [{ product_id: u.product_id, daily_price: daily, deposit: 0, line_total: fee }],
    p_money: { charged_days: 2, rental_fee: fee, advance_amount: 0, deposit_total: 0 },
    p_hold_until: new Date(Date.now() + 20 * 60_000).toISOString(),
    p_is_demo: true,
  });
  expect(made.error).toBeNull();
  expect((await db.rpc("move_booking", { p_booking: id, p_to: "confirmed", p_reason: "test" })).error).toBeNull();
  code = (await db.from("bookings").select("code").eq("id", id).single()).data!.code;
  const fresh = async () => (await loadBooking(code))!;

  const plain = (await priceForDates(await fresh(), at(day), at(addDays(day, 1)))).fee;
  expect((await removeDiscount(code)).ok).toBe(false);
  expect(await addDiscount(code, 100, "Regular customer")).toEqual({ ok: true });
  expect(await addDiscount(code, 50, "Friend or family")).toEqual({ ok: true });
  expect(await fresh()).toMatchObject({ rentalFee: fee - 150, discount: 150, discountReason: "Friend or family" });
  expect((await priceForDates(await fresh(), at(day), at(addDays(day, 1)))).fee).toBe(plain - 150);

  expect(await removeDiscount(code)).toEqual({ ok: true });
  expect(await fresh()).toMatchObject({ rentalFee: fee, discount: 0, discountReason: null });
  expect((await removeDiscount(code)).ok).toBe(false);
  expect((await fresh()).rentalFee).toBe(fee);
});
