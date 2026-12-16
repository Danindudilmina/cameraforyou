import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import type { StaffSession } from "@/lib/auth";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { colomboDateKey, colomboDateTime, formatDayTime } from "@/lib/format";
import { parseRange } from "@/lib/booking/range";
import { siteUrl } from "@/lib/booking/token";
import { sendEmail, ownerEmail } from "@/lib/messages/send";
import { lostScannedEmail } from "@/lib/messages/templates";
import { parseScan } from "@/lib/labels/codes";
import type { BookingView } from "@/lib/booking/service";
import { getBookingSettings } from "@/lib/booking/quote";

/*
 * Scanning (docs/addon-qr-whatsapp.md, Part A). Every scan is checked here and saved in
 * scan_events, which is never edited. A scan only ticks an item: booking status changes only
 * when staff press Finish pickup or Finish return.
 */

type Db = ReturnType<typeof createAdminClient>;

export const scanInput = z.object({
  raw: z.string().trim().min(1).max(300),
  method: z.enum(["camera", "typed"]),
  clientId: z.uuid(),
  scannedAt: z.iso.datetime({ offset: true }),
});
export type ScanInput = z.infer<typeof scanInput>;

export type Tone = "good" | "bad" | "warn";
/** What the phone shows after a scan. `itemId` ticks that booking item. */
export type ScanReply = {
  tone: Tone;
  title: string;
  detail?: string;
  result: string;
  itemId?: string;
  unit?: { id: string; shortCode: string; name: string };
  swap?: { itemId: string; unitId: string; clientId: string; shortCode: string };
  /** For the general Scan screen: what to offer next. */
  next?: UnitNext;
  bookingCode?: string;
  lost?: { since: string; reason: string | null };
};

export type UnitNext =
  | { kind: "pickup"; code: string; customer: string; when: string }
  | { kind: "return"; code: string; customer: string; when: string; overdue: boolean }
  | { kind: "inspect"; code: string }
  | { kind: "maintenance"; reservationId: string; reason: string; until: string }
  | { kind: "available"; nextBooking: string | null }
  | { kind: "lost" };

type Unit = {
  id: string;
  short_code: string;
  serial_number: string;
  product_id: string;
  location_id: string;
  active: boolean;
  archived_at: string | null;
  condition: string;
  lost_at: string | null;
  lost_reason: string | null;
  products: { name: string } | { name: string }[] | null;
};

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
const unitName = (u: Unit) => one(u.products)?.name ?? "";
const UNIT_SELECT = "id, short_code, serial_number, product_id, location_id, active, archived_at, condition, lost_at, lost_reason, products (name)";

/** The phone's clock, kept within a day of the server's (a wrong phone clock cannot rewrite history). */
function scanTime(input: ScanInput, now = new Date()): Date {
  const t = new Date(input.scannedAt);
  if (Number.isNaN(t.getTime()) || t.getTime() > now.getTime() + 5 * 60_000 || t.getTime() < now.getTime() - 86_400_000) return now;
  return t;
}

type Found = { kind: "unit"; unit: Unit; labelId: string | null } | { kind: "booking"; code: string } | { kind: "replaced" } | { kind: "unknown" };

async function find(db: Db, raw: string): Promise<Found> {
  const target = parseScan(raw);
  if (!target) return { kind: "unknown" };
  if (target.kind === "booking") return { kind: "booking", code: target.code };
  if (target.kind === "short") {
    const { data } = await db.from("units").select(UNIT_SELECT).eq("short_code", target.code).maybeSingle();
    return data ? { kind: "unit", unit: data as Unit, labelId: null } : { kind: "unknown" };
  }
  const { data: label } = await db.from("unit_labels").select(`id, active, units (${UNIT_SELECT})`).eq("code", target.code).maybeSingle();
  if (!label) return { kind: "unknown" };
  if (!label.active) return { kind: "replaced" };
  const unit = one(label.units as Unit | Unit[] | null);
  return unit ? { kind: "unit", unit, labelId: label.id } : { kind: "unknown" };
}

type Save = {
  input: ScanInput;
  me: StaffSession;
  purpose: "lookup" | "pickup" | "return" | "prepare" | "stock";
  found: Found;
  result: string;
  bookingId?: string | null;
  itemId?: string | null;
  detail?: Record<string, unknown>;
};

/** Saves the scan once. A scan sent again (dropped connection) returns what was saved the first time. */
async function save(db: Db, s: Save): Promise<{ duplicate: boolean; result: string; itemId: string | null }> {
  const unit = s.found.kind === "unit" ? s.found.unit : null;
  const { error } = await db.from("scan_events").insert({
    client_id: s.input.clientId,
    unit_id: unit?.id ?? null,
    label_id: s.found.kind === "unit" ? s.found.labelId : null,
    typed: s.input.method === "typed" ? s.input.raw.slice(0, 40) : null,
    method: s.input.method,
    purpose: s.purpose,
    booking_id: s.bookingId ?? null,
    booking_item_id: s.itemId ?? null,
    location_id: unit?.location_id ?? s.me.locationId ?? null,
    result: s.result,
    detail: s.detail ?? {},
    scanned_by: s.me.userId,
    scanned_at: scanTime(s.input).toISOString(),
  });
  if (error?.code === "23505") {
    const { data } = await db.from("scan_events").select("result, booking_item_id").eq("client_id", s.input.clientId).single();
    return { duplicate: true, result: data?.result ?? s.result, itemId: data?.booking_item_id ?? null };
  }
  if (error) throw new Error(error.message);
  return { duplicate: false, result: s.result, itemId: s.itemId ?? null };
}

const t = () => getMessages().admin.scan;

function common(found: Found, me: StaffSession): ScanReply | null {
  const m = t();
  if (found.kind === "unknown") return { tone: "bad", result: "unknown", title: m.unknown, detail: m.unknownHint };
  if (found.kind === "replaced") return { tone: "bad", result: "replaced", title: m.replaced, detail: m.replacedHint };
  if (found.kind === "unit" && me.role === "partner" && found.unit.location_id !== me.locationId) return { tone: "bad", result: "other_location", title: m.otherLocation };
  return null;
}

const unitRef = (u: Unit) => ({ id: u.id, shortCode: u.short_code, name: unitName(u) });

/** Where a unit is now, for the general Scan screen and to stop wrong scans at the counter. */
export async function unitNow(db: Db, u: Unit, now = new Date()): Promise<UnitNext> {
  if (u.lost_at) return { kind: "lost" };
  const { data: items } = await db
    .from("booking_items")
    .select("id, item_status, inspected_at, bookings!inner (code, status, pickup_at, return_at, customers (full_name))")
    .eq("unit_id", u.id)
    .in("bookings.status", ["confirmed", "picked_up", "returned"]);
  const rows = (items ?? []).map((i) => ({ ...i, b: one(i.bookings as unknown as { code: string; status: string; pickup_at: string; return_at: string; customers: unknown }) }));
  const out = rows.find((r) => r.b?.status === "picked_up" && r.item_status === "active");
  if (out?.b) return { kind: "return", code: out.b.code, customer: one(out.b.customers as { full_name: string } | null)?.full_name ?? "", when: formatDayTime(new Date(out.b.return_at)), overdue: new Date(out.b.return_at) < now };
  const back = rows.find((r) => r.b && ["picked_up", "returned"].includes(r.b.status) && r.item_status === "returned" && !r.inspected_at);
  if (back?.b) return { kind: "inspect", code: back.b.code };
  const endOfToday = colomboDateTime(colomboDateKey(new Date(now.getTime() + 86_400_000)), 0);
  const pickup = rows
    .filter((r) => r.b?.status === "confirmed" && r.item_status === "active" && new Date(r.b.pickup_at) < endOfToday)
    .sort((x, y) => x.b!.pickup_at.localeCompare(y.b!.pickup_at))[0];
  if (pickup?.b) return { kind: "pickup", code: pickup.b.code, customer: one(pickup.b.customers as { full_name: string } | null)?.full_name ?? "", when: formatDayTime(new Date(pickup.b.pickup_at)) };

  const { data: res } = await db.from("unit_reservations").select("id, kind, period, reason, bookings (code)").eq("unit_id", u.id).eq("active", true);
  const ranges = (res ?? []).map((r) => ({ ...r, range: parseRange(r.period as string), code: one(r.bookings as unknown as { code: string } | null)?.code ?? null }));
  const maint = ranges.find((r) => r.kind === "maintenance" && r.range && r.range.from <= now && r.range.to > now);
  if (maint) return { kind: "maintenance", reservationId: maint.id, reason: maint.reason ?? "", until: formatDayTime(maint.range!.to) };
  const next = ranges.filter((r) => r.range && r.range.from > now && ["rental", "hold"].includes(r.kind)).sort((x, y) => x.range!.from.getTime() - y.range!.from.getTime())[0];
  return { kind: "available", nextBooking: next ? `${next.code ?? ""} · ${formatDayTime(next.range!.from)}`.trim() : null };
}

/** Lost or stolen: a full-screen warning here, and an email to the owner (at most one an hour per unit). */
async function lostAlert(db: Db, u: Unit, me: StaffSession) {
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await db.from("scan_events").select("id", { count: "exact", head: true }).eq("unit_id", u.id).eq("result", "lost").gte("created_at", since);
  if ((count ?? 0) > 1) return;
  await sendEmail({
    ...lostScannedEmail({
      unit: u.short_code,
      item: unitName(u),
      lostOn: formatDayTime(new Date(u.lost_at!)),
      staff: me.fullName ?? me.email,
      when: formatDayTime(new Date()),
      reason: u.lost_reason ?? "",
      link: `${siteUrl()}/admin/units/${u.id}`,
    }),
    template: "owner_lost_scanned",
    to: ownerEmail(),
  });
}

/** The Scan screen: what is this, and what can I do with it? */
export async function lookupScan(me: StaffSession, input: ScanInput): Promise<ScanReply> {
  const db = createAdminClient();
  const m = t();
  const found = await find(db, input.raw);
  const stop = common(found, me);
  if (stop) {
    await save(db, { input, me, purpose: "lookup", found, result: stop.result });
    return stop;
  }
  if (found.kind === "booking") {
    const { data: b } = await db.from("bookings").select("id, code").eq("code", found.code).maybeSingle();
    await save(db, { input, me, purpose: "lookup", found, result: b ? "booking" : "unknown", bookingId: b?.id });
    return b ? { tone: "good", result: "booking", title: fill(m.bookingFound, { code: b.code }), bookingCode: b.code } : { tone: "bad", result: "unknown", title: m.unknown };
  }
  if (found.kind !== "unit") return { tone: "bad", result: "unknown", title: m.unknown };
  const u = found.unit;
  const next = await unitNow(db, u);
  const saved = await save(db, { input, me, purpose: "lookup", found, result: next.kind === "lost" ? "lost" : "ok", detail: { state: next.kind } });
  if (next.kind === "lost") {
    if (!saved.duplicate) await lostAlert(db, u, me);
    return { tone: "bad", result: "lost", title: fill(m.lostTitle, { unit: u.short_code }), detail: m.lostDetail, unit: unitRef(u), next, lost: { since: formatDayTime(new Date(u.lost_at!)), reason: u.lost_reason } };
  }
  return { tone: "good", result: "ok", title: `${unitName(u)} · ${u.short_code}`, unit: unitRef(u), next };
}

/** Which pickup scans are already saved for this booking (to restore ticks and to check Finish). */
export async function confirmedScans(bookingId: string, purpose: "pickup" | "return" | "prepare") {
  const { data } = await createAdminClient()
    .from("scan_events")
    .select("booking_item_id, unit_id, scanned_at")
    .eq("booking_id", bookingId)
    .eq("purpose", purpose)
    .eq("result", "ok")
    .not("booking_item_id", "is", null)
    .order("scanned_at");
  return (data ?? []) as { booking_item_id: string; unit_id: string; scanned_at: string }[];
}

async function overlapFor(db: Db, unitId: string, from: Date, to: Date): Promise<string | null> {
  const { data } = await db.from("unit_reservations").select("kind, period, bookings (code)").eq("unit_id", unitId).eq("active", true);
  const clash = (data ?? []).find((r) => {
    const range = parseRange(r.period as string);
    return range && range.from < to && range.to > from;
  });
  if (!clash) return null;
  return one(clash.bookings as unknown as { code: string } | null)?.code ?? getMessages().admin.calendar.kinds[clash.kind as "maintenance"];
}

/** A scan during pickup or return of one booking. */
export async function bookingScan(me: StaffSession, b: BookingView, purpose: "pickup" | "return", input: ScanInput): Promise<ScanReply> {
  const db = createAdminClient();
  const m = t();
  const found = await find(db, input.raw);
  const stop = common(found, me);
  if (stop || found.kind !== "unit") {
    const reply = stop ?? { tone: "bad" as const, result: "booking_qr", title: m.bookingQrHere };
    await save(db, { input, me, purpose, found, result: reply.result, bookingId: b.id });
    return reply;
  }
  const u = found.unit;
  const ref = unitRef(u);
  const reply = async (r: ScanReply, itemId: string | null = null, detail: Record<string, unknown> = {}): Promise<ScanReply> => {
    const saved = await save(db, { input, me, purpose, found, result: r.result, bookingId: b.id, itemId, detail });
    if (saved.duplicate && saved.result === "ok" && saved.itemId) return { ...r, tone: "good", result: "ok", itemId: saved.itemId };
    if (r.result === "lost" && !saved.duplicate) await lostAlert(db, u, me);
    return { ...r, unit: ref };
  };

  if (u.lost_at) return reply({ tone: "bad", result: "lost", title: fill(m.lostTitle, { unit: u.short_code }), detail: m.lostDetail, lost: { since: formatDayTime(new Date(u.lost_at)), reason: u.lost_reason } });

  const done = await confirmedScans(b.id, purpose);
  const item = b.items.find((i) => i.unitId === u.id);

  if (purpose === "pickup") {
    if (b.status !== "confirmed") return reply({ tone: "bad", result: "not_ready", title: m.notReadyPickup });
    if (item) {
      if (done.some((d) => d.booking_item_id === item.id && d.unit_id === u.id)) return reply({ tone: "warn", result: "already", title: fill(m.already, { unit: u.short_code }), itemId: item.id }, null);
      return reply({ tone: "good", result: "ok", title: `${ref.name} · ${u.short_code}`, itemId: item.id }, item.id);
    }
    // Not this booking's unit. Same model and free for the whole booking: offer a swap.
    const sameModel = b.items.find((i) => i.productId === u.product_id && !done.some((d) => d.booking_item_id === i.id && d.unit_id === i.unitId));
    if (!sameModel) {
      const needs = [...new Set(b.items.map((i) => i.name))].join(", ");
      return reply({ tone: "bad", result: "wrong_model", title: fill(m.wrongModel, { this: ref.name, needs }) });
    }
    const now = await unitNow(db, u);
    if (now.kind === "return") return reply({ tone: "bad", result: "with_customer", title: fill(m.withCustomer, { unit: u.short_code, code: now.code }) });
    if (now.kind === "maintenance") return reply({ tone: "bad", result: "maintenance", title: fill(m.inMaintenance, { unit: u.short_code }), detail: now.reason });
    if (now.kind === "inspect") return reply({ tone: "bad", result: "not_inspected", title: fill(m.notInspected, { unit: u.short_code, code: now.code }) });
    if (!u.active || u.archived_at || ["retired", "needs_repair"].includes(u.condition)) return reply({ tone: "bad", result: "not_rentable", title: fill(m.notRentable, { unit: u.short_code }) });
    const { data: bk } = await db.from("bookings").select("pickup_at, return_at, location_id").eq("id", b.id).single();
    if (bk && bk.location_id !== u.location_id) return reply({ tone: "bad", result: "other_location", title: m.otherLocation });
    const gapH = (await getBookingSettings()).prepGapHours;
    const clash = bk ? await overlapFor(db, u.id, new Date(bk.pickup_at), new Date(new Date(bk.return_at).getTime() + gapH * 3_600_000)) : "?";
    if (clash) return reply({ tone: "bad", result: "busy", title: fill(m.busy, { unit: u.short_code, what: clash }) });
    return reply({ tone: "warn", result: "swap_possible", title: fill(m.swapOffer, { unit: u.short_code, other: sameModel.shortCode ?? sameModel.serial ?? "" }), swap: { itemId: sameModel.id, unitId: u.id, clientId: input.clientId, shortCode: u.short_code } });
  }

  // Return
  if (b.status !== "picked_up") return reply({ tone: "bad", result: "not_out", title: m.notOut });
  if (item) {
    if (item.itemStatus !== "active" || done.some((d) => d.booking_item_id === item.id && d.unit_id === u.id)) return reply({ tone: "warn", result: "already", title: fill(m.already, { unit: u.short_code }), itemId: item.itemStatus === "active" ? item.id : undefined });
    return reply({ tone: "good", result: "ok", title: `${ref.name} · ${u.short_code}`, itemId: item.id }, item.id);
  }
  const now = await unitNow(db, u);
  if (now.kind === "return" || now.kind === "pickup") return reply({ tone: "bad", result: "other_booking", title: fill(m.otherBooking, { unit: u.short_code, code: now.code }), detail: m.neverMix });
  return reply({ tone: "bad", result: "not_on_booking", title: fill(m.notOnBooking, { unit: u.short_code, code: b.code }) });
}

/** "Use this one instead": the swap still has to pass the database's double-booking check. */
export async function swapToScanned(me: StaffSession, b: BookingView, itemId: string, unitId: string): Promise<ScanReply> {
  const db = createAdminClient();
  const m = t();
  const item = b.items.find((i) => i.id === itemId);
  if (!item || b.status !== "confirmed") return { tone: "bad", result: "swap_failed", title: m.swapFailed };
  const { data: u } = await db.from("units").select(UNIT_SELECT).eq("id", unitId).maybeSingle();
  if (!u || (u as Unit).product_id !== item.productId) return { tone: "bad", result: "swap_failed", title: m.swapFailed };
  const { error } = await db.rpc("swap_unit", { p_item: itemId, p_unit: unitId, p_by: me.userId });
  if (error) return { tone: "bad", result: "swap_failed", title: error.message === "unavailable" ? fill(m.busy, { unit: (u as Unit).short_code, what: "" }) : m.swapFailed };
  await save(db, {
    input: { raw: (u as Unit).short_code, method: "typed", clientId: crypto.randomUUID(), scannedAt: new Date().toISOString() },
    me,
    purpose: "pickup",
    found: { kind: "unit", unit: u as Unit, labelId: null },
    result: "ok",
    bookingId: b.id,
    itemId,
    detail: { swappedFrom: item.unitId },
  });
  return { tone: "good", result: "ok", title: fill(m.swapped, { unit: (u as Unit).short_code }), itemId, unit: unitRef(u as Unit) };
}

/** Prepare: scan tomorrow's (or today's) items while packing. */
export async function prepareScan(me: StaffSession, input: ScanInput): Promise<ScanReply> {
  const db = createAdminClient();
  const m = t();
  const found = await find(db, input.raw);
  const stop = common(found, me);
  if (stop || found.kind !== "unit") {
    const r = stop ?? { tone: "bad" as const, result: "booking_qr", title: m.unitOnly };
    await save(db, { input, me, purpose: "prepare", found, result: r.result });
    return r;
  }
  const u = found.unit;
  const until = colomboDateTime(colomboDateKey(new Date(Date.now() + 2 * 86_400_000)), 0);
  const { data: rows } = await db
    .from("booking_items")
    .select("id, bookings!inner (id, code, status, pickup_at)")
    .eq("unit_id", u.id)
    .eq("item_status", "active")
    .eq("bookings.status", "confirmed")
    .lt("bookings.pickup_at", until.toISOString());
  const hit = (rows ?? []).map((r) => ({ id: r.id, b: one(r.bookings as unknown as { id: string; code: string; pickup_at: string }) })).sort((x, y) => (x.b?.pickup_at ?? "").localeCompare(y.b?.pickup_at ?? ""))[0];
  if (!hit?.b) {
    await save(db, { input, me, purpose: "prepare", found, result: "not_needed" });
    return { tone: "warn", result: "not_needed", title: fill(m.notNeeded, { unit: u.short_code }), unit: unitRef(u) };
  }
  const saved = await save(db, { input, me, purpose: "prepare", found, result: "ok", bookingId: hit.b.id, itemId: hit.id });
  return { tone: saved.duplicate ? "warn" : "good", result: "ok", title: fill(m.packed, { unit: u.short_code, code: hit.b.code }), unit: unitRef(u), bookingCode: hit.b.code };
}

/** Stock check: each scan is one unit found on the shelf. */
export async function stockScan(me: StaffSession, session: string, input: ScanInput): Promise<ScanReply> {
  const db = createAdminClient();
  const m = t();
  const found = await find(db, input.raw);
  const stop = common(found, me);
  if (stop || found.kind !== "unit") {
    const r = stop ?? { tone: "bad" as const, result: "booking_qr", title: m.unitOnly };
    await save(db, { input, me, purpose: "stock", found, result: r.result, detail: { session } });
    return r;
  }
  const u = found.unit;
  await save(db, { input, me, purpose: "stock", found, result: "ok", detail: { session } });
  return { tone: u.lost_at ? "bad" : "good", result: "ok", title: `${unitName(u)} · ${u.short_code}`, detail: u.lost_at ? fill(m.lostTitle, { unit: u.short_code }) : undefined, unit: unitRef(u) };
}

export type StockRow = { id: string; shortCode: string; name: string; why?: string };

/** Found, missing and unexpected units for one stock check. */
export async function stockResult(me: StaffSession, session: string) {
  const db = createAdminClient();
  const m = t();
  const { data: scans } = await db.from("scan_events").select("unit_id").eq("purpose", "stock").eq("scanned_by", me.userId).contains("detail", { session }).not("unit_id", "is", null);
  const seen = new Set((scans ?? []).map((s) => s.unit_id as string));
  let q = db.from("units").select(UNIT_SELECT).is("archived_at", null);
  if (me.role === "partner" && me.locationId) q = q.eq("location_id", me.locationId);
  const { data: units } = await q;
  const all = (units ?? []) as Unit[];
  const { data: out } = await db.from("booking_items").select("unit_id, bookings!inner (code, status)").eq("item_status", "active").eq("bookings.status", "picked_up");
  const away = new Map((out ?? []).map((o) => [o.unit_id as string, one(o.bookings as unknown as { code: string })?.code ?? ""]));
  const row = (u: Unit, why?: string): StockRow => ({ id: u.id, shortCode: u.short_code, name: unitName(u), why });
  const found: StockRow[] = [];
  const missing: StockRow[] = [];
  const unexpected: StockRow[] = [];
  for (const u of all) {
    const expected = u.active && !u.lost_at && !away.has(u.id);
    if (seen.has(u.id)) {
      if (expected) found.push(row(u));
      else unexpected.push(row(u, u.lost_at ? m.whyLost : away.has(u.id) ? fill(m.whyOut, { code: away.get(u.id)! }) : m.whyInactive));
    } else if (expected) missing.push(row(u));
  }
  const byCode = (a: StockRow, b: StockRow) => a.shortCode.localeCompare(b.shortCode);
  return { found: found.sort(byCode), missing: missing.sort(byCode), unexpected: unexpected.sort(byCode) };
}

export { find as findScanTarget };
