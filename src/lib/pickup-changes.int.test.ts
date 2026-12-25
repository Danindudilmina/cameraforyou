/*
 * Add gear at pickup by scanning it (owner request, 20 Dec 2026): the scanned unit itself is added
 * as a rental, the rental fee and deposit go up, a repeated scan never adds twice, a unit that's
 * busy is refused, and an item added by mistake comes off again. One DEMO booking, removed after.
 * Run: npm run test:scan
 */
import { afterAll, describe, expect, it, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: () => {} }));
vi.mock("@/lib/messages/send", () => ({ sendEmail: async () => ({ ok: true }), ownerEmail: () => "owner@example.invalid", emailConfigured: () => false }));
// Deposits on here, so the added item's deposit is checked too. The real reader needs the running site.
vi.mock("@/lib/features", () => ({ getFeatures: async () => ({ reports: false, kits: false, coupons: false, free_alerts: false, gear_finder: false, reviews: false, deposits: true }) }));
vi.mock("@/lib/booking/quote", () => ({ getBookingSettings: async () => ({ prepGapHours: 2, graceHours: 1, discounts: [] }) }));
const { createAdminClient } = await import("@/lib/supabase/admin");
const { loadBooking } = await import("@/lib/booking/service");
const { addByScan, bookingScan, confirmedScans } = await import("@/lib/scan/service");
const { addableGear, addGearBeforePickup, removePickupItem } = await import("@/lib/booking/pickup-changes");
const { addDays } = await import("@/lib/dates");
const { colomboDateKey } = await import("@/lib/format");

const db = createAdminClient();
const bookingId = randomUUID();
const day = addDays(colomboDateKey(new Date()), 75);
const input = (raw: string, clientId = randomUUID()) => ({ raw, method: "typed" as const, clientId, scannedAt: new Date().toISOString() });

afterAll(async () => {
  await db.from("scan_events").delete().eq("booking_id", bookingId);
  await db.from("bookings").delete().eq("id", bookingId).eq("is_demo", true);
});

describe("add gear at pickup by scanning", () => {
  it("adds the scanned unit, never twice, refuses busy gear, and can be undone", async () => {
    const { data: owner } = await db.from("profiles").select("id").eq("role", "owner").limit(1).single();
    const me = { userId: owner!.id, email: "test@example.invalid", role: "owner" as const, fullName: "Add test", locationId: null };
    const { data: loc } = await db.from("locations").select("id").eq("slug", "moratuwa").single();
    const { data: out } = await db.from("booking_items").select("unit_id, bookings!inner (status)").eq("bookings.status", "picked_up");
    // Back but not checked yet: rightly refused at the counter, so not usable here.
    const { data: unchecked } = await db.from("booking_items").select("unit_id").eq("item_status", "returned").is("inspected_at", null);
    const busy = new Set([...(out ?? []), ...(unchecked ?? [])].map((x) => x.unit_id));
    const { data: units } = await db
      .from("units")
      .select("id, short_code, product_id, condition, products (daily_price, deposit)")
      .eq("is_demo", true).eq("active", true).is("archived_at", null).is("lost_at", null).eq("location_id", loc!.id)
      .not("condition", "in", "(retired,needs_repair)").order("short_code");
    const free = (units ?? []).filter((u) => !busy.has(u.id));
    const main = free[0];
    const extra = free.find((u) => u.product_id !== main.product_id)!;
    const mp = Array.isArray(main.products) ? main.products[0] : main.products;
    const ep = Array.isArray(extra.products) ? extra.products[0] : extra.products;

    const { data: c } = await db.from("customers").upsert({ full_name: "Pickup Add Tester (DEMO)", phone: "+94770000005", email: "pickup-add-test@example.invalid", is_demo: true }, { onConflict: "email" }).select("id").single();
    const fee = mp.daily_price * 2;
    expect(
      (await db.rpc("create_held_booking", {
        p_booking_id: bookingId,
        p_token_hash: createHash("sha256").update(randomUUID()).digest("hex"),
        p_customer: c!.id,
        p_location: loc!.id,
        p_pickup: new Date(`${day}T10:00:00+05:30`).toISOString(),
        p_return: new Date(`${addDays(day, 2)}T10:00:00+05:30`).toISOString(),
        p_items: [{ product_id: main.product_id, daily_price: mp.daily_price, deposit: mp.deposit, line_total: fee }],
        p_money: { charged_days: 2, rental_fee: fee, advance_amount: 0, deposit_total: mp.deposit },
        p_hold_until: new Date(Date.now() + 20 * 60_000).toISOString(),
        p_is_demo: true,
      })).error,
    ).toBeNull();
    expect((await db.rpc("move_booking", { p_booking: bookingId, p_to: "confirmed", p_reason: "test" })).error).toBeNull();
    const { data: b0 } = await db.from("bookings").select("code").eq("id", bookingId).single();
    const fresh = async () => (await loadBooking(b0!.code))!;

    const b0Item = (await fresh()).items[0].id;

    // Scan the extra item: added, with its rental and deposit.
    const first = input(extra.short_code);
    const r = await addByScan(me, await fresh(), first);
    expect(r.result).toBe("added");
    let b = await fresh();
    const added = b.items.find((i) => i.unitId === extra.id)!;
    expect(added.addedAtPickup).toBe(true);
    expect(b.rentalFee).toBe(fee + ep.daily_price * 2);
    expect(b.depositTotal).toBe(mp.deposit + ep.deposit);

    // The same scan sent again (dropped connection) doesn't add twice; scanning it again says "already".
    expect((await addByScan(me, await fresh(), first)).result).toBe("added");
    expect((await addByScan(me, await fresh(), input(extra.short_code))).result).toBe("already");
    expect((await fresh()).items).toHaveLength(2);

    // A unit taken by another booking at that time is refused.
    const other = free.find((u) => u.id !== main.id && u.id !== extra.id);
    if (other) {
      const { data: rows } = await db.from("unit_reservations").insert({ unit_id: other.id, kind: "block", period: `[${new Date(`${day}T00:00:00+05:30`).toISOString()},${new Date(`${addDays(day, 3)}T00:00:00+05:30`).toISOString()})`, reason: "test" }).select("id");
      const busyReply = await addByScan(me, await fresh(), input(other.short_code));
      await db.from("unit_reservations").delete().in("id", (rows ?? []).map((x) => x.id));
      expect(busyReply.result).toBe("busy");
    }

    // A unit booked from tomorrow (part-way through this booking): the message says when, and
    // names another unit of the same item that is free for the whole time.
    const groups = new Map<string, typeof free>();
    for (const u of free) if (u.id !== main.id && u.id !== extra.id) groups.set(u.product_id, [...(groups.get(u.product_id) ?? []), u]);
    const pair = [...groups.values()].find((g) => g.length >= 2);
    expect(pair, "needs demo gear with two free units of one model").toBeTruthy();
    if (pair) {
      const [bookedSoon, spare] = pair;
      const { data: rows } = await db
        .from("unit_reservations")
        .insert({ unit_id: bookedSoon.id, kind: "block", period: `[${new Date(`${addDays(day, 1)}T09:00:00+05:30`).toISOString()},${new Date(`${addDays(day, 3)}T09:00:00+05:30`).toISOString()})`, reason: "test" })
        .select("id");
      const msg = await addByScan(me, await fresh(), input(bookedSoon.short_code));
      await db.from("unit_reservations").delete().in("id", (rows ?? []).map((x) => x.id));
      expect(msg.result).toBe("busy");
      expect(msg.title).toContain(bookedSoon.short_code);
      expect(msg.title).toMatch(/from .*9:00 am/);
      expect(msg.detail).toContain(spare.short_code);
      expect((await fresh()).items).toHaveLength(2);
    }

    // Added by mistake: it comes off again and the totals go back.
    expect((await removePickupItem(await fresh(), me, added.id)).ok).toBe(true);
    b = await fresh();
    expect(b.items).toHaveLength(1);
    expect(b.rentalFee).toBe(fee);
    expect(b.depositTotal).toBe(mp.deposit);

    // Added on the booking page, before pickup: the listed price, reserved at once, but not counted as scanned.
    const list = await addableGear(b);
    if (!list.ok) throw new Error(list.error);
    const row = list.gear.find((g) => g.id === extra.product_id)!;
    expect(row.line).toBe(ep.daily_price * 2);
    const r2 = await addGearBeforePickup(b, me, extra.product_id);
    expect(r2).toMatchObject({ ok: true, line: row.line });
    b = await fresh();
    expect(b.rentalFee).toBe(fee + row.line);
    const more = b.items.find((i) => i.id !== b0Item)!;
    const scanned = async () => (await confirmedScans({ id: bookingId }, "pickup")).some((x) => x.booking_item_id === more.id);
    expect(await scanned()).toBe(false);
    const after = await addableGear(b);
    expect(after.ok && (after.gear.find((g) => g.id === extra.product_id)?.free ?? 0)).toBe(row.free - 1);
    // It comes off again until it is scanned; after the scan it stays.
    expect((await removePickupItem(b, me, more.id)).ok).toBe(true);
    expect((await fresh()).rentalFee).toBe(fee);
    // By scanning at the counter instead: counts as scanned straight away.
    expect((await addByScan(me, await fresh(), input(extra.short_code))).result).toBe("added");
    b = await fresh();
    const byScan = b.items.find((i) => i.id !== b0Item)!;
    expect((await confirmedScans({ id: bookingId }, "pickup")).some((x) => x.booking_item_id === byScan.id && x.added)).toBe(true);
    expect((await bookingScan(me, b, "pickup", input(extra.short_code))).result).toBe("already");
    expect((await removePickupItem(b, me, byScan.id)).ok).toBe(true);
    // And one added on the page is then scanned like any other item.
    expect((await addGearBeforePickup(await fresh(), me, extra.product_id)).ok).toBe(true);
    b = await fresh();
    const last = b.items.find((i) => i.id !== b0Item)!;
    expect((await bookingScan(me, b, "pickup", input(last.shortCode!))).result).toBe("ok");
    expect(await removePickupItem(await fresh(), me, last.id)).toEqual({ ok: false, error: "scanned" });
    // Dates that have passed: change them first.
    expect(await addableGear({ ...b, returnAt: "2026-12-01T03:30:00Z" })).toEqual({ ok: false, error: "past" });
  });
});
