/*
 * Reviews against the real database, on a DEMO booking made here and removed afterwards.
 * Only a closed booking can review, once; the private link is needed; nothing is public until approved;
 * the public list holds no customer details. Run: npm run test:scan
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, updateTag: () => {}, cacheTag: () => {}, cacheLife: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => {} }), headers: async () => new Headers() }));
vi.mock("next/server", () => ({ connection: async () => {}, after: (fn: () => unknown) => fn() }));
let reviewsOn = true;
vi.mock("@/lib/features", () => ({ getFeatures: async () => ({ reviews: reviewsOn }) }));

const { createAdminClient } = await import("@/lib/supabase/admin");
const { submitReview } = await import("@/app/(site)/booking/actions");
const { getPublishedReviews } = await import("./reviews-data");

const db = createAdminClient();
const DAY = 86_400_000;
const k = randomUUID();
const bookingId = randomUUID();
let code = "";
let customerId = "";

beforeAll(async () => {
  const { data: products } = await db.from("products").select("id, daily_price, deposit, units (active, archived_at, condition)").eq("is_demo", true);
  const product = (products ?? []).find((p) => p.units.some((u) => u.active && !u.archived_at && u.condition !== "retired"))!;
  const { data: loc } = await db.from("locations").select("id").eq("slug", "moratuwa").single();
  const { data: c, error: ce } = await db.from("customers").upsert({ full_name: "Review Tester (DEMO)", phone: "+94770000002", email: "review-test@example.invalid", is_demo: true }, { onConflict: "email" }).select("id").single();
  if (ce) throw new Error(ce.message);
  customerId = c!.id;
  const day = new Date(Date.now() + 150 * DAY).toISOString().slice(0, 10);
  const pickup = new Date(`${day}T10:00:00+05:30`);
  const fee = product.daily_price * 2;
  const { error } = await db.rpc("create_held_booking", {
    p_booking_id: bookingId,
    p_token_hash: createHash("sha256").update(k).digest("hex"),
    p_customer: customerId,
    p_location: loc!.id,
    p_pickup: pickup.toISOString(),
    p_return: new Date(pickup.getTime() + 2 * DAY).toISOString(),
    p_items: [{ product_id: product.id, daily_price: product.daily_price, deposit: product.deposit, line_total: fee }],
    p_money: { charged_days: 2, rental_fee: fee, advance_amount: Math.round(fee / 2), deposit_total: product.deposit },
    p_hold_until: new Date(Date.now() + 20 * 60000).toISOString(),
    p_is_demo: true,
  });
  if (error) throw new Error(error.message);
  const { data: b } = await db.from("bookings").select("code").eq("id", bookingId).single();
  code = b!.code;
});

afterAll(async () => {
  await db.from("reviews").delete().eq("booking_id", bookingId);
  await db.from("payments").delete().eq("booking_id", bookingId);
  await db.from("bookings").delete().eq("id", bookingId);
  await db.from("customers").delete().eq("id", customerId);
});

const count = async () => (await db.from("reviews").select("id", { count: "exact", head: true }).eq("booking_id", bookingId)).count;

describe("reviews", () => {
  it("refuses a booking that isn't closed", async () => {
    expect(await submitReview(code, k, 5, "Too early")).toEqual({ ok: false, error: "generic" });
    expect(await count()).toBe(0);
  });

  it("accepts a closed booking's review once, waiting for the owner", async () => {
    for (const to of ["awaiting_payment", "confirmed", "picked_up", "returned", "closed"]) {
      const { error } = await db.rpc("move_booking", { p_booking: bookingId, p_to: to });
      if (error) throw new Error(`${to}: ${error.message}`);
    }
    expect(await submitReview(code, "wrong-link", 5, "x")).toEqual({ ok: false, error: "generic" });
    expect(await submitReview(code, k, 0, "x")).toEqual({ ok: false, error: "rating" });
    reviewsOn = false;
    expect(await submitReview(code, k, 5, "switched off")).toEqual({ ok: false, error: "generic" });
    reviewsOn = true;
    expect(await submitReview(code, k, 5, "Great camera, see https://spam.example")).toEqual({ ok: true });
    expect(await submitReview(code, k, 1, "second try")).toEqual({ ok: true });
    const { data } = await db.from("reviews").select("rating, body, status, display_name, gear").eq("booking_id", bookingId);
    expect(data).toHaveLength(1);
    expect(data![0]).toMatchObject({ rating: 5, body: "Great camera, see", status: "pending", display_name: "Review" });
    expect(data![0].gear).not.toContain("DEMO");
  });

  it("shows nothing in public until the owner approves, then no customer details", async () => {
    const mine = async () => (await getPublishedReviews(50)).find((r) => r.body === "Great camera, see");
    expect(await mine()).toBeUndefined();
    await db.from("reviews").update({ status: "approved" }).eq("booking_id", bookingId);
    const r = await mine();
    expect(r).toBeDefined();
    expect(Object.keys(r!).sort()).toEqual(["body", "gear", "id", "month", "name", "rating"]);
    expect(r!.name).toBe("Review");
  });
});
