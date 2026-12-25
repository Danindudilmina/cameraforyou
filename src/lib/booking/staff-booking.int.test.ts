/*
 * Staff booking for a caller, against the real database, on DEMO gear only; everything made is removed.
 * Emails are captured, not sent. Reading the browser's cookies fails the test: staff bookings must not use them.
 * Run: npm run test:scan
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {}, after: () => {} }));
vi.mock("next/headers", () => ({
  cookies: async () => {
    throw new Error("Staff bookings must not read cookies");
  },
}));
const sent: { template: string; to: string | null }[] = [];
vi.mock("@/lib/messages/send", () => ({
  ownerEmail: () => "owner@example.invalid",
  sendEmail: async (m: { template: string; to: string | null }) => {
    sent.push(m);
    return { ok: true };
  },
}));

const { createAdminClient } = await import("@/lib/supabase/admin");
const { addDays } = await import("@/lib/dates");
const { colomboDateKey } = await import("@/lib/format");
const { staffBook, staffFindCustomer, staffGear } = await import("./staff-booking");

const db = createAdminClient();
const PHONE = "+94700000001";
const start = addDays(colomboDateKey(new Date()), 75);
const dates = `${start}T09:00~${addDays(start, 2)}T09:00`;
let by = { userId: "", name: "Test staff", isOwner: false };
let gear = { id: "", name: "", total: 0, free: 0 };
let madeCustomer = false;

const mine = async () => (await db.from("customers").select("id").eq("phone", PHONE)).data ?? [];
const input = (over = {}) => ({ dates, place: "moratuwa", items: [{ id: gear.id, qty: 1 }], phone: "070 000 0001", name: "Staff Booking Tester (DEMO)", expected: gear.total, ...over });

beforeAll(async () => {
  // The made-up number must be unused, so nothing real is removed afterwards.
  expect(await mine()).toEqual([]);
  madeCustomer = true;
  const { data: staff } = await db.from("profiles").select("id").eq("role", "owner").limit(1).single();
  by = { ...by, userId: staff!.id };
  const { data: demo } = await db.from("products").select("id").eq("is_demo", true);
  const list = await staffGear(dates, "moratuwa");
  if (!list.ok) throw new Error(list.reason);
  expect(list.days).toBe(2);
  gear = list.gear.find((g) => g.free > 0 && demo!.some((d) => d.id === g.id))!;
  expect(gear.total).toBeGreaterThan(0);
});

afterAll(async () => {
  if (!madeCustomer) return;
  for (const c of await mine()) {
    await db.from("bookings").delete().eq("customer_id", c.id).eq("is_demo", true);
    await db.from("customers").delete().eq("id", c.id);
  }
});

describe("staff booking for a caller", () => {
  it("refuses without making anything: bad dates, number, name, or a price other than the one read out", async () => {
    expect(await staffBook(input({ dates: "2020-01-01T09:00~2020-01-02T09:00" }), by)).toMatchObject({ reason: "past" });
    expect(await staffBook(input({ place: "nowhere" }), by)).toMatchObject({ reason: "place" });
    expect(await staffBook(input({ phone: "12" }), by)).toMatchObject({ reason: "phone" });
    expect(await staffBook(input({ name: " " }), by)).toMatchObject({ reason: "name" });
    expect(await staffBook(input({ expected: gear.total - 1 }), by)).toEqual({ ok: false, reason: "price", total: gear.total });
    expect(await staffFindCustomer("070 000 0001")).toEqual({ ok: true, known: null });
    expect(sent).toEqual([]);
  });

  it("books at once, pays at pickup, reserves the gear and records who made it", async () => {
    const r = await staffBook(input(), by);
    expect(r).toMatchObject({ ok: true, waiting: false });
    const code = (r as { code: string }).code;
    const { data: b } = await db.from("bookings").select("id, status, advance_amount, rental_fee, created_by, status_changed_by, status_reason, is_demo").eq("code", code).single();
    expect(b).toMatchObject({ status: "confirmed", advance_amount: 0, rental_fee: gear.total, created_by: by.userId, status_changed_by: by.userId, status_reason: "Booked by Test staff, pays at pickup", is_demo: true });
    const { data: units } = await db.from("unit_reservations").select("kind, expires_at").eq("booking_id", b!.id).eq("active", true);
    expect(units).toEqual([{ kind: "rental", expires_at: null }]);
    expect(sent.map((m) => m.template).sort()).toEqual(["owner_new_booking_pay_later", "reserved"]);
    expect(await staffFindCustomer("0700000001")).toMatchObject({ known: { name: "Staff Booking Tester (DEMO)", isNew: true, flag: "none" } });
    const after = await staffGear(dates, "moratuwa");
    expect(after.ok && after.gear.find((g) => g.id === gear.id)!.free).toBe(gear.free - 1);
  });

  it("cannot book more than is free", async () => {
    const before = (await db.from("bookings").select("id", { count: "exact", head: true })).count;
    const qty = gear.free; // one is now taken
    // Not the same tap again (that gives back the first booking), but a new order some minutes later.
    await db.from("bookings").update({ created_at: new Date(Date.now() - 5 * 60_000).toISOString() }).eq("customer_id", (await db.from("customers").select("id").eq("phone", PHONE).single()).data!.id);
    expect(await staffBook(input({ items: [{ id: gear.id, qty }], expected: gear.total * qty }), by)).toMatchObject({ reason: "unavailable", item: gear.name });
    expect((await db.from("bookings").select("id", { count: "exact", head: true })).count).toBe(before);
  });

  it("a customer the owner approves each time waits for the owner; do-not-rent is refused", async () => {
    await db.from("customers").update({ flag: "do_not_rent", flag_reason: "Test" }).eq("phone", PHONE);
    expect(await staffBook(input(), by)).toMatchObject({ reason: "blocked" });
    await db.from("customers").update({ flag: "needs_approval", flag_reason: "Test" }).eq("phone", PHONE);
    const later = addDays(start, 5);
    const r = await staffBook(input({ dates: `${later}T09:00~${addDays(later, 2)}T09:00` }), by);
    expect(r).toMatchObject({ ok: true, waiting: true });
  });
});
