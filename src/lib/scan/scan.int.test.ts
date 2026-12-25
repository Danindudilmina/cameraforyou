/*
 * QR add-on step 1 against the real database, on DEMO gear only; everything made is removed.
 * Pickup by scanning (wrong model, same model swap offer, scanned twice, typed code, resend after a
 * dropped connection), part return then full return, units unavailable until checked, lost unit
 * warning, scan history that cannot be edited. Emails are captured, not sent.
 * Run: npm run test:scan
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";

vi.mock("server-only", () => ({}));
const sent: { template: string; to: string; text: string }[] = [];
vi.mock("@/lib/messages/send", () => ({
  sendEmail: async (m: { template: string; to: string; text: string }) => {
    sent.push(m);
    return { ok: true };
  },
  ownerEmail: () => "owner@example.invalid",
  emailConfigured: () => false,
}));
vi.mock("@/lib/booking/quote", () => ({ getBookingSettings: async () => ({ prepGapHours: 2, graceHours: 1 }) }));
// Phase 6 switches (read inside completeReturn): off, as at launch.
vi.mock("@/lib/features", () => ({ getFeatures: async () => ({ reports: false, kits: false, coupons: false, free_alerts: false, gear_finder: false, reviews: false }) }));

const { createAdminClient } = await import("@/lib/supabase/admin");
const { loadBooking } = await import("@/lib/booking/service");
const scan = await import("./service");
const handover = await import("@/lib/booking/handover");

const { bankPayments, moneyState } = await import("@/lib/booking/counter");

const db = createAdminClient();
const DAY = 86_400_000;
type Unit = { id: string; short_code: string; product_id: string; unit_labels: { code: string; active: boolean }[] };

let me: { userId: string; email: string; role: "owner"; fullName: string; locationId: null };
let bookingId = "";
let code = "";
let customerId = "";
let A: Unit, A2: Unit, B: Unit, Other: Unit;

const made = new Set<string>();
const input = (raw: string, method: "camera" | "typed" = "camera", clientId: string = randomUUID()) => {
  made.add(clientId);
  return { raw, method, clientId, scannedAt: new Date().toISOString() };
};
const url = (u: Unit) => `https://cameraforyou-test.vercel.app/q/${u.unit_labels.find((l) => l.active)!.code}`;
const fresh = async () => (await loadBooking(code))!;

beforeAll(async () => {
  const { data: owner } = await db.from("profiles").select("id, full_name").eq("role", "owner").limit(1).single();
  me = { userId: owner!.id, email: "test@example.invalid", role: "owner", fullName: "Scan test", locationId: null };
  const { data: units } = await db
    .from("units")
    .select("id, short_code, product_id, active, archived_at, condition, lost_at, unit_labels (code, active)")
    .eq("is_demo", true)
    .eq("active", true)
    .is("archived_at", null)
    .is("lost_at", null)
    .order("short_code");
  // Skip gear that is out with a customer right now (e.g. the owner's own test pickups).
  const { data: out } = await db.from("booking_items").select("unit_id, bookings!inner (status)").eq("bookings.status", "picked_up").eq("item_status", "active");
  const busy = new Set((out ?? []).map((x) => x.unit_id));
  const usable = (units ?? []).filter((u) => !["retired", "needs_repair"].includes(u.condition) && !busy.has(u.id)) as unknown as Unit[];
  const byProduct = new Map<string, Unit[]>();
  for (const u of usable) byProduct.set(u.product_id, [...(byProduct.get(u.product_id) ?? []), u]);
  const two = [...byProduct.values()].find((l) => l.length >= 2);
  if (!two) throw new Error("Needs demo gear with two units of one model (npm run demo:add).");
  [A, A2] = two;
  const others = usable.filter((u) => u.product_id !== A.product_id);
  // Moved to another place later on, which is refused for gear with a booking still to come or in maintenance.
  const { data: ahead } = await db.from("unit_reservations").select("unit_id").eq("active", true).in("kind", ["rental", "hold"]).overlaps("period", `[${new Date().toISOString()},)`);
  // A move blocks the unit for 30 days, so nothing at all may be in the way that long.
  const { data: blocked } = await db.from("unit_reservations").select("unit_id").eq("active", true).overlaps("period", `[${new Date().toISOString()},${new Date(Date.now() + 31 * DAY).toISOString()})`);
  const booked = new Set([...(ahead ?? []), ...(blocked ?? [])].map((x) => x.unit_id));
  const { data: unchecked } = await db.from("booking_items").select("unit_id").eq("item_status", "returned").is("inspected_at", null);
  for (const x of unchecked ?? []) booked.add(x.unit_id);
  Other = others.find((u) => !booked.has(u.id))!;
  // A model with one unit only, so the database has to pick this one; not in maintenance today.
  const { data: shut } = await db.from("unit_reservations").select("unit_id").eq("active", true).eq("kind", "maintenance").overlaps("period", `[${new Date().toISOString()},${new Date(Date.now() + 60_000).toISOString()})`);
  B = others.find((u) => u.product_id !== Other?.product_id && (units ?? []).filter((x) => x.product_id === u.product_id).length === 1 && !(shut ?? []).some((x) => x.unit_id === u.id))!;
  if (!B || !Other) throw new Error("Needs three demo models.");

  const { data: products } = await db.from("products").select("id, daily_price, deposit").in("id", [A.product_id, B.product_id]);
  const price = (id: string) => products!.find((p) => p.id === id)!;
  const { data: loc } = await db.from("locations").select("id").eq("slug", "moratuwa").single();
  const { data: c } = await db.from("customers").upsert({ full_name: "Scan Test (DEMO)", phone: "+94770000002", email: "scan-test@example.invalid", is_demo: true }, { onConflict: "email" }).select("id").single();
  customerId = c!.id;

  // 90 days ahead so no real booking is in the way; 2 days.
  const day = new Date(Date.now() + 90 * DAY).toISOString().slice(0, 10);
  const pickup = new Date(`${day}T10:00:00+05:30`);
  const ret = new Date(pickup.getTime() + 2 * DAY);
  bookingId = randomUUID();
  const items = [A, B].map((u) => ({ product_id: u.product_id, daily_price: price(u.product_id).daily_price, deposit: price(u.product_id).deposit, line_total: price(u.product_id).daily_price * 2 }));
  const fee = items.reduce((n, i) => n + i.line_total, 0);
  const deposit = items.reduce((n, i) => n + i.deposit, 0);
  const { error } = await db.rpc("create_held_booking", {
    p_booking_id: bookingId,
    p_token_hash: createHash("sha256").update(randomUUID()).digest("hex"),
    p_customer: customerId,
    p_location: loc!.id,
    p_pickup: pickup.toISOString(),
    p_return: ret.toISOString(),
    p_items: items,
    p_money: { charged_days: 2, rental_fee: fee, advance_amount: fee, deposit_total: deposit },
    p_hold_until: new Date(Date.now() + 20 * 60_000).toISOString(),
    p_is_demo: true,
  });
  if (error) throw new Error(`hold: ${error.message} ${error.details ?? ""}`);
  await db.rpc("move_booking", { p_booking: bookingId, p_to: "awaiting_payment" });
  await db.from("payments").insert({ booking_id: bookingId, customer_id: customerId, kind: "advance", method: "cash", amount: fee, status: "confirmed" });
  const { error: ce } = await db.rpc("move_booking", { p_booking: bookingId, p_to: "confirmed" });
  if (ce) throw new Error(`confirm: ${ce.message}`);
  const { data: b } = await db.from("bookings").select("code").eq("id", bookingId).single();
  code = b!.code;
  // Put unit A (not A2) and B on the booking, whatever the database picked.
  const v = await fresh();
  const itemA = v.items.find((i) => i.productId === A.product_id)!;
  if (itemA.unitId !== A.id) [A, A2] = [A2, A];
});

afterAll(async () => {
  if (A2?.id) await db.from("units").update({ lost_at: null, lost_reason: null, lost_by: null, active: true }).eq("id", A2.id);
  if (bookingId) {
    await db.from("scan_events").delete().eq("booking_id", bookingId);
    const { data: hs } = await db.from("handovers").select("id").eq("booking_id", bookingId);
    for (const h of hs ?? []) await db.from("handover_photos").delete().eq("handover_id", h.id);
    await db.from("damage_reports").delete().eq("booking_id", bookingId);
    await db.from("handovers").delete().eq("booking_id", bookingId);
    await db.from("maintenance").delete().like("reason", `After ${code}%`);
    await db.from("unit_reservations").delete().like("reason", `After ${code}%`);
    await db.from("payments").delete().eq("booking_id", bookingId);
    await db.from("message_log").delete().eq("booking_id", bookingId);
    await db.from("bookings").delete().eq("id", bookingId);
    await db.from("audit_log").delete().eq("entity_id", code);
  }
  // Only the scans made by this test, never the owner's own.
  // An old label's scan has no unit: the database keeps it for good, and would refuse the whole delete.
  const { error: kept } = await db.from("scan_events").delete().in("client_id", [...made]).not("unit_id", "is", null);
  expect(kept).toBeNull();
  if (customerId) await db.from("customers").delete().eq("id", customerId);
});

describe("pickup by scanning", () => {
  it("will not finish until every unit is scanned", async () => {
    const r = await handover.completePickup(await fresh(), me as never, { idChecked: true, ticks: {}, photos: [], balanceMethod: "cash", depositMethod: "cash", lowerDeposit: null, signaturePath: `${bookingId}/pickup/x.png` });
    expect(r).toEqual({ ok: false, error: expect.stringContaining("Scan every item") });
  });

  it("names a wrong model", async () => {
    const r = await scan.bookingScan(me as never, await fresh(), "pickup", input(url(Other)));
    expect(r.result).toBe("wrong_model");
    expect(r.tone).toBe("bad");
  });

  it("offers a free unit of the same model instead", async () => {
    const r = await scan.bookingScan(me as never, await fresh(), "pickup", input(url(A2)));
    expect(r.result).toBe("swap_possible");
    expect(r.swap?.unitId).toBe(A2.id);
  });

  it("ticks an item still out with someone else, with a warning", async () => {
    const i = input(url(A));
    const read = await scan.readBookingScan(code, "pickup", i);
    if (read.found.kind !== "unit") throw new Error("unit not found");
    expect(Array.isArray(read.found.unit.booking_items)).toBe(true);
    read.found.unit.booking_items = [{ id: randomUUID(), item_status: "active", inspected_at: null, bookings: { code: "CFY-OTHR", status: "picked_up" } }];
    const r = await scan.bookingScan(me as never, await fresh(), "pickup", i, read);
    expect(r).toMatchObject({ tone: "warn", result: "ok", bookingCode: "CFY-OTHR", itemId: expect.any(String) });
    // The other one of the same model is free: it can be given instead, and is only ticked once scanned.
    const to = r.others!.find((x) => x.unitId === A2.id)!;
    expect(to).toMatchObject({ itemId: r.itemId, shortCode: A2.short_code });
    expect(await scan.swapToScanned(me as never, await fresh(), to.itemId, to.unitId, false)).toMatchObject({ result: "swapped", itemId: r.itemId });
    const now = (await fresh()).items.find((x) => x.id === r.itemId)!;
    expect(now.unitId).toBe(A2.id);
    expect((await scan.confirmedScans({ code }, "pickup")).some((x) => x.booking_item_id === now.id && x.unit_id === A2.id)).toBe(false);
    // Ticked, then another of the same model is scanned: offered as a change, not called a wrong model.
    const j = input(url(A2));
    expect((await scan.bookingScan(me as never, await fresh(), "pickup", j)).result).toBe("ok");
    const k = input(url(A));
    const offer = await scan.bookingScan(me as never, await fresh(), "pickup", k);
    if (offer.result !== "with_customer") expect(offer).toMatchObject({ result: "swap_possible", swap: { unitId: A.id } });
    // A unit reserved for someone else at that time is refused.
    const { data: block } = await db.from("unit_reservations").insert({ unit_id: A.id, kind: "block", period: `[${(await fresh()).pickupAt},${(await fresh()).returnAt})`, reason: "test" }).select("id").single();
    expect((await scan.swapToScanned(me as never, await fresh(), now.id, A.id, false)).result).toBe("swap_failed");
    await db.from("unit_reservations").delete().eq("id", block!.id);
    await db.from("scan_events").delete().in("client_id", [j, k].map((x) => (x as { clientId: string }).clientId));
    expect((await db.rpc("swap_unit", { p_item: now.id, p_unit: A.id, p_by: me.userId })).error).toBeNull();
    // Sent again after a dropped connection: still ticked, still warned.
    expect(await scan.bookingScan(me as never, await fresh(), "pickup", i, read)).toMatchObject({ tone: "warn", result: "ok", bookingCode: "CFY-OTHR" });
    // Back, or only booked for later: no warning.
    read.found.unit.booking_items = [
      { id: randomUUID(), item_status: "returned", inspected_at: null, bookings: { code: "CFY-OTHR", status: "picked_up" } },
      { id: randomUUID(), item_status: "active", inspected_at: null, bookings: { code: "CFY-NEXT", status: "confirmed" } },
    ];
    const clear = input(url(A));
    expect(await scan.bookingScan(me as never, await fresh(), "pickup", clear, read)).toMatchObject({ tone: "good", result: "ok" });
    await db.from("scan_events").delete().in("client_id", [i, clear].map((x) => (x as { clientId: string }).clientId));
  });

  it("ticks the right unit, once", async () => {
    const clientId = randomUUID();
    const first = await scan.bookingScan(me as never, await fresh(), "pickup", input(url(A), "camera", clientId));
    expect(first.result).toBe("ok");
    expect(first.itemId).toBeTruthy();
    // Sent again after a dropped connection: saved once, same answer.
    const again = await scan.bookingScan(me as never, await fresh(), "pickup", input(url(A), "camera", clientId));
    expect(again.result).toBe("ok");
    const { count } = await db.from("scan_events").select("id", { count: "exact", head: true }).eq("client_id", clientId);
    expect(count).toBe(1);
    // Scanned twice: counted once.
    const twice = await scan.bookingScan(me as never, await fresh(), "pickup", input(url(A)));
    expect(twice.result).toBe("already");
  });

  it("accepts the short code typed by hand, and ignores junk", async () => {
    const typed = await scan.bookingScan(me as never, await fresh(), "pickup", input(B.short_code.toLowerCase().replace("-", ""), "typed"));
    expect(typed.result).toBe("ok");
    const junk = await scan.bookingScan(me as never, await fresh(), "pickup", input("hello"));
    expect(junk.result).toBe("unknown");
  });

  it("a booking QR opens its booking, and nothing changes yet", async () => {
    const r = await scan.lookupScan(me as never, input(`https://cameraforyou.lk/admin/bookings/${code}`));
    expect(r.open).toBe(`/admin/bookings/${code}`);
    expect((await fresh()).status).toBe("confirmed");
    const partner = await scan.lookupScan({ ...me, role: "partner" } as never, input(code, "typed"));
    expect(partner.open).toBeUndefined();
  });

  it("finishes the pickup once all are scanned; a bank transfer keeps its slip photo and can be marked not found", async () => {
    // The booking is paid; Rs 5,000 more (as if gear was added) is paid at the counter.
    const paidFee = (await fresh()).rentalFee;
    expect((await db.from("bookings").update({ rental_fee: paidFee + 5000 }).eq("id", bookingId)).error).toBeNull();
    const before = await fresh();
    const due = handover.pickupDue(before);
    expect(due.balance).toBe(5000);
    const input = { idChecked: true, ticks: {}, photos: [], balanceMethod: "bank_transfer", depositMethod: "cash", lowerDeposit: null, signaturePath: `${bookingId}/pickup/x.png` };
    // Only a photo uploaded for this pickup is accepted.
    expect((await handover.completePickup(before, me as never, { ...input, slipPath: "someone-else/pickup/slip.jpg" })).ok).toBe(false);
    const slipPath = `${bookingId}/pickup/slip.jpg`;
    const r = await handover.completePickup(before, me as never, { ...input, slipPath });
    expect(r).toEqual({ ok: true });
    const b = await fresh();
    expect(b.status).toBe("picked_up");
    const paid = bankPayments(b.payments);
    expect(paid).toMatchObject([{ kind: "balance", amount: due.balance, slipPath }]);
    expect(b.payments.filter((p) => p.method === "cash").every((p) => p.slipPath === null)).toBe(true);
    expect(moneyState(b.rentalFee, b.payments).rentalOwed).toBe(0);
    // What "Money not found" adds (rejectSlip): the rental is due again, the entry itself stays.
    const fix = await db.from("payments").insert({ booking_id: bookingId, customer_id: b.customer.id, kind: "refund", method: "adjustment", amount: due.balance, status: "confirmed", corrects_payment_id: paid[0].id }).select("id").single();
    expect(fix.error).toBeNull();
    const after = await fresh();
    expect(bankPayments(after.payments)).toEqual([]);
    expect(moneyState(after.rentalFee, after.payments).rentalOwed).toBe(due.balance);
    // As it was, for the return tests below.
    await db.from("payments").delete().in("id", [fix.data!.id, paid[0].id]);
    await db.from("bookings").update({ rental_fee: paidFee }).eq("id", bookingId);
  });
});

describe("return by scanning", () => {
  it("an item or booking QR opens the booking while the gear is out", async () => {
    expect((await scan.lookupScan(me as never, input(url(A)))).open).toBe(`/admin/bookings/${code}?scan=${A.short_code}`);
    expect((await scan.lookupScan(me as never, input(code, "typed"))).open).toBe(`/admin/bookings/${code}`);
    // Out on two bookings (an earlier return never finished): the one collected last opens.
    const out = (c: string, at: string) => ({ id: randomUUID(), item_status: "active", inspected_at: null, bookings: { code: c, status: "picked_up", pickup_at: at, return_at: at, customers: { full_name: "X" }, handovers: [{ kind: "pickup", completed_at: at }] } });
    const q = input(url(A));
    const read = await scan.readLookup(q);
    if (read.found.kind !== "unit") throw new Error("unit not found");
    expect(JSON.stringify(read.found.unit.booking_items)).toContain("completed_at");
    const [old, last] = [out("CFY-OLDX", "2026-12-20T05:00:00+00:00"), out("CFY-LAST", "2026-12-25T05:00:00+00:00")];
    for (const list of [[old, last], [last, old]]) {
      read.found.unit.booking_items = list;
      expect((await scan.lookupScan(me as never, q, read)).open).toBe(`/admin/bookings/CFY-LAST?scan=${A.short_code}`);
    }
    // Answered first, saved right after: the scan is still saved, once, even if sent twice.
    const j = input(url(A));
    const work: (() => Promise<void>)[] = [];
    for (let n = 0; n < 2; n++) expect((await scan.lookupScan(me as never, j, undefined, (w) => work.push(w))).open).toBe(`/admin/bookings/${code}?scan=${A.short_code}`);
    expect(work).toHaveLength(2);
    for (const w of work) await w();
    const kept = await db.from("scan_events").select("result, purpose").eq("client_id", (j as { clientId: string }).clientId);
    expect(kept.data).toEqual([{ result: "ok", purpose: "lookup" }]);
    expect((await fresh()).status).toBe("picked_up");
  });

  it("a scan read ahead, while the role is checked, gives the same answer", async () => {
    const i = input(url(A2));
    const ahead = await scan.bookingScan(me as never, await fresh(), "return", i, await scan.readBookingScan(code, "return", i));
    expect(ahead.result).toBe("not_on_booking");
    const j = input(A.short_code, "typed");
    const look = await scan.lookupScan(me as never, j, await scan.readLookup(j));
    expect(look.next).toMatchObject({ kind: "return", code });
  });

  it("refuses a unit from outside the booking", async () => {
    const r = await scan.bookingScan(me as never, await fresh(), "return", input(url(A2)));
    expect(r.result).toBe("not_on_booking");
  });

  it("names the booking an item from another customer belongs to", async (t) => {
    const { data: out } = await db.from("booking_items").select("units!inner (short_code, archived_at), bookings!inner (code, status)").eq("bookings.status", "picked_up").eq("item_status", "active").neq("bookings.code", code).is("units.archived_at", null);
    const theirs = (out ?? []) as unknown as { units: { short_code: string }; bookings: { code: string } }[];
    if (!theirs.length) return t.skip();
    const r = await scan.bookingScan(me as never, await fresh(), "return", input(theirs[0].units.short_code, "typed"));
    expect(r.result).toBe("other_booking");
    expect(theirs.filter((x) => x.units.short_code === theirs[0].units.short_code).map((x) => x.bookings.code)).toContain(r.bookingCode);
    expect((await fresh()).status).toBe("picked_up");
  });

  it("keeps the booking open after a part return and names what is missing", async () => {
    expect((await scan.bookingScan(me as never, await fresh(), "return", input(url(A)))).result).toBe("ok");
    const r = await handover.completeCheckIn(await fresh(), me as never, {});
    expect(r).toEqual({ ok: true });
    const b = await fresh();
    expect(b.status).toBe("picked_up");
    expect(b.items.find((i) => i.unitId === A.id)?.itemStatus).toBe("returned");
    expect(b.items.find((i) => i.unitId === B.id)?.itemStatus).toBe("active");
    const mail = sent.find((m) => m.template === "part_return");
    expect(mail?.text).toContain(B.short_code);
  });

  it("returns when the rest is back, and the units stay unavailable until checked", async () => {
    expect((await scan.bookingScan(me as never, await fresh(), "return", input(url(A)))).result).toBe("already");
    expect((await scan.bookingScan(me as never, await fresh(), "return", input(url(B)))).result).toBe("ok");
    expect(await handover.completeCheckIn(await fresh(), me as never, {})).toEqual({ ok: true });
    const b = await fresh();
    expect(b.status).toBe("returned");
    expect(sent.some((m) => m.template === "items_back")).toBe(true);
    const { data: res } = await db.from("unit_reservations").select("active").eq("booking_id", bookingId).eq("active", true);
    expect(res?.length).toBe(2);
  });

  it("scans of gear that is back open the booking", async () => {
    for (const raw of [url(A), code]) expect((await scan.lookupScan(me as never, input(raw))).open).toBe(`/admin/bookings/${code}`);
  });

  it("checking the gear settles the deposit and frees the units", async () => {
    const b = await fresh();
    // A damage bigger than the deposit held: the rest is paid by bank transfer, with a photo of the slip.
    const held = (await handover.returnQuote(b)).depositHeld;
    const done = { photos: [], damages: [{ itemId: b.items[0].id, what: "Scan test damage", charge: held + 1_000 }], lateFeeOverride: null, backMethod: "cash", payMethod: "bank_transfer", units: {} };
    expect((await handover.completeReturn(b, me as never, { ...done, slipPath: `${bookingId}/pickup/slip.jpg` })).ok).toBe(false);
    const slipPath = `${bookingId}/return/slip.jpg`;
    const r = await handover.completeReturn(b, me as never, { ...done, slipPath });
    expect(r).toEqual({ ok: true });
    const after = await fresh();
    const paid = after.payments.filter((p) => p.kind === "damage_charge" && p.method === "bank_transfer");
    expect(paid).toMatchObject([{ amount: 1_000, slipPath }]);
    expect(after.payments.filter((p) => p.slipPath === slipPath)).toHaveLength(1);
    expect(after.status).toBe("closed");
    expect(after.items.every((i) => i.inspectedAt)).toBe(true);
    const { data: res } = await db.from("unit_reservations").select("period").eq("booking_id", bookingId).eq("active", true);
    const { parseRange } = await import("@/lib/booking/range");
    // Freed from now (this test booking starts in the future, so from its start).
    for (const x of res ?? []) {
      const r = parseRange(x.period as string)!;
      expect(r.to.getTime()).toBeLessThanOrEqual(Math.max(Date.now(), r.from.getTime() + 60_000) + 60_000);
    }
    // Retrying does not charge or pay twice.
    const payments = after.payments.length;
    await handover.completeReturn(after, me as never, { photos: [], damages: [], lateFeeOverride: null, backMethod: "cash", payMethod: "cash", units: {} });
    expect((await fresh()).payments.length).toBe(payments);
  });
});

describe("other scans", () => {
  it("warns about a unit reported lost or stolen and tells the owner", async () => {
    await db.from("units").update({ lost_at: new Date().toISOString(), lost_reason: "scan test", active: false }).eq("id", A2.id);
    const r = await scan.lookupScan(me as never, input(url(A2)));
    expect(r.result).toBe("lost");
    expect(sent.some((m) => m.template === "owner_lost_scanned")).toBe(true);
  });

  it("never lets scan history be edited", async () => {
    const { data: row } = await db.from("scan_events").select("id").eq("booking_id", bookingId).limit(1).single();
    const { error } = await db.from("scan_events").update({ result: "changed" }).eq("id", row!.id);
    // Refused outright (no permission), and a trigger refuses it too.
    expect(error).not.toBeNull();
  });

  it("an old label stops working after Replace label", async () => {
    const old = url(B);
    const { data: before } = await db.from("unit_labels").select("id").eq("unit_id", B.id).eq("active", true).single();
    const { data: newCode, error } = await db.rpc("replace_unit_label", { p_unit: B.id, p_by: me.userId, p_reason: "scan test" });
    expect(error).toBeNull();
    const r = await scan.lookupScan(me as never, input(old));
    // Back to the label it had, so a printed test label keeps working.
    await db.from("unit_labels").delete().eq("unit_id", B.id).eq("code", newCode as string);
    expect((await db.from("unit_labels").update({ active: true, retired_at: null, retired_by: null, retire_reason: null }).eq("id", before!.id)).error).toBeNull();
    expect((await scan.readLookup(input(old))).found.kind).toBe("unit");
    expect(r.result).toBe("replaced");
  });
});

describe("move between places", () => {
  let home = "";
  let away = { id: "", name: "" };
  afterAll(async () => {
    if (!Other?.id) return;
    await db.from("units").update({ location_id: home, moving_to: null, moving_since: null, moving_block: null }).eq("id", Other.id);
    await db.from("scan_events").delete().eq("unit_id", Other.id).eq("purpose", "move");
    await db.from("scan_events").delete().eq("unit_id", A.id).eq("purpose", "move");
    await db.from("unit_reservations").delete().eq("unit_id", Other.id).eq("kind", "block").like("reason", "Moving to %");
    await db.from("audit_log").delete().eq("entity_id", Other.id).like("action", "unit.move_%");
  });

  it("refuses a unit with a booking still to come", async () => {
    const { data: u } = await db.from("units").select("location_id").eq("id", A.id).single();
    const { data: locs } = await db.from("locations").select("id").eq("active", true).neq("id", u!.location_id).limit(1);
    const r = await scan.moveScan(me as never, locs![0].id, input(url(A)));
    expect(r.result).toBe("booked");
    // The soonest booking on this unit: ours, or an earlier DEMO booking left by other tests.
    expect(r.title).toMatch(/is booked here: CFY-/);
  });

  it("sends a free unit, blocks it while moving, then moves it on arrival", async () => {
    const { data: u } = await db.from("units").select("location_id").eq("id", Other.id).single();
    home = u!.location_id;
    const { data: locs } = await db.from("locations").select("id, name").eq("active", true).neq("id", home).limit(1);
    away = locs![0];

    const same = await scan.moveScan(me as never, home, input(url(Other)));
    expect(same.result).toBe("same_place");

    const sent1 = await scan.moveScan(me as never, away.id, input(url(Other)));
    expect(sent1.result).toBe("sent");
    const { data: moving } = await db.from("units").select("location_id, moving_to, moving_block").eq("id", Other.id).single();
    expect(moving!.moving_to).toBe(away.id);
    expect(moving!.location_id).toBe(home);
    const { data: block } = await db.from("unit_reservations").select("active, kind").eq("id", moving!.moving_block!).single();
    expect(block).toEqual({ active: true, kind: "block" });

    const look = await scan.lookupScan(me as never, input(url(Other)));
    expect(look.next?.kind).toBe("moving");

    const arrived = await scan.moveScan(me as never, home, input(url(Other)));
    expect(arrived.result).toBe("arrived");
    expect(arrived.title).toContain(away.name);
    const { data: there } = await db.from("units").select("location_id, moving_to").eq("id", Other.id).single();
    expect(there).toEqual({ location_id: away.id, moving_to: null });
    const { data: ended } = await db.from("unit_reservations").select("active, period").eq("id", moving!.moving_block!).maybeSingle();
    // Ended now (or switched off if it had not started): no longer in the way of bookings.
    const { parseRange } = await import("@/lib/booking/range");
    expect(!ended?.active || parseRange(ended.period as string)!.to.getTime() <= Date.now() + 1000).toBe(true);
  });
});
