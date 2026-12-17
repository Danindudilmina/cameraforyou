/*
 * Opening hours per branch, against the real database settings (owner decision 17 Dec 2026:
 * every branch open 24 hours, 7 days). The server must accept a Saturday pickup and a Saturday
 * return at each branch, and a Friday to Monday rental. One DEMO hold is made and removed.
 * Run: npm run test:scan
 */
import { afterAll, describe, expect, it, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";

const jar = new Map<string, string>();
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, updateTag: () => {}, cacheTag: () => {}, cacheLife: () => {} }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (jar.has(n) ? { name: n, value: jar.get(n)! } : undefined), getAll: () => [], set: () => {} }),
  headers: async () => new Headers(),
}));
vi.mock("next/server", () => ({ connection: async () => {}, after: (fn: () => unknown) => fn() }));

const { getChosenDates, getPublicSettings, rulesFor, getPlaces } = await import("@/lib/catalogue/data");
const { isOpenAt, nextOpenAt, serializeDates } = await import("@/lib/catalogue/dates");
const { replyDeadline } = await import("@/lib/booking/rules");
const { addDays } = await import("@/lib/dates");
const { colomboDateKey } = await import("@/lib/format");
const { createAdminClient } = await import("@/lib/supabase/admin");

const db = createAdminClient();
// A Saturday about 5 weeks ahead (Colombo date).
let sat = addDays(colomboDateKey(new Date()), 35);
while (new Date(`${sat}T12:00:00+05:30`).getUTCDay() !== 6) sat = addDays(sat, 1);
const fri = addDays(sat, 6);
const mon = addDays(fri, 3);

async function accepted(place: string, d: { start: string; end: string; pickupMinutes: number; returnMinutes: number }) {
  jar.set("cfy_place", place);
  jar.set("cfy_dates", serializeDates(d));
  return getChosenDates();
}

describe("opening hours by branch", () => {
  it("every branch is shown to customers", async () => {
    expect((await getPlaces()).map((p) => p.slug).sort()).toEqual(["bambalapitiya", "galle", "moratuwa"]);
  });

  it.each(["moratuwa", "bambalapitiya", "galle"])("%s: Saturday 2:00 am pickup and Saturday 11:30 pm return are accepted", async (place) => {
    const d = { start: sat, end: addDays(sat, 7), pickupMinutes: 120, returnMinutes: 1410 };
    expect(await accepted(place, d)).toEqual(d);
  });

  it.each(["moratuwa", "bambalapitiya", "galle"])("%s: Friday 6:00 pm to Monday 10:00 am is accepted", async (place) => {
    const d = { start: fri, end: mon, pickupMinutes: 1080, returnMinutes: 600 };
    expect(await accepted(place, d)).toEqual(d);
  });

  it("a request sent at 2:30 am gets the plain 24-hour reply time (always open)", async () => {
    const r = rulesFor(await getPublicSettings(), "galle");
    const now = new Date(`${sat}T02:30:00+05:30`);
    const pickup = new Date(`${mon}T10:00:00+05:30`);
    const d = replyDeadline(now, pickup, { hours: 24, until_hours_before_pickup: 3 }, (t) => nextOpenAt(t, r), (t) => isOpenAt(t, r));
    expect(d.getTime() - now.getTime()).toBe(24 * 3_600_000);
  });

  const bookingId = randomUUID();
  afterAll(async () => {
    await db.from("bookings").delete().eq("id", bookingId).eq("is_demo", true);
  });

  it("the database takes a Saturday-to-Saturday DEMO booking", async () => {
    const { data: products } = await db.from("products").select("id, daily_price, deposit, units (active, archived_at, condition)").eq("is_demo", true);
    const product = (products ?? []).find((p) => p.units.some((u) => u.active && !u.archived_at && u.condition !== "retired"))!;
    const { data: loc } = await db.from("locations").select("id").eq("slug", "moratuwa").single();
    const { data: c } = await db.from("customers").upsert({ full_name: "Hours Tester (DEMO)", phone: "+94770000003", email: "hours-test@example.invalid", is_demo: true }, { onConflict: "email" }).select("id").single();
    const fee = product.daily_price * 7;
    const { error } = await db.rpc("create_held_booking", {
      p_booking_id: bookingId,
      p_token_hash: createHash("sha256").update(randomUUID()).digest("hex"),
      p_customer: c!.id,
      p_location: loc!.id,
      p_pickup: new Date(`${addDays(sat, 14)}T02:00:00+05:30`).toISOString(),
      p_return: new Date(`${addDays(sat, 21)}T23:30:00+05:30`).toISOString(),
      p_items: [{ product_id: product.id, daily_price: product.daily_price, deposit: product.deposit, line_total: fee }],
      p_money: { charged_days: 8, rental_fee: fee, advance_amount: Math.round(fee / 3), deposit_total: product.deposit },
      p_hold_until: new Date(Date.now() + 20 * 60_000).toISOString(),
      p_is_demo: true,
    });
    expect(error).toBeNull();
  });
});
