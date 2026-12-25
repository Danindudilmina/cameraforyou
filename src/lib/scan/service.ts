import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import type { StaffSession } from "@/lib/auth";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { colomboDateKey, colomboDateTime, depositText, formatDayTime, formatRs } from "@/lib/format";
import { parseRange } from "@/lib/booking/range";
import { statusKind } from "@/lib/booking/status-look";
import { siteUrl } from "@/lib/booking/token";
import { sendEmail, ownerEmail } from "@/lib/messages/send";
import { lostScannedEmail } from "@/lib/messages/templates";
import { parseScan } from "@/lib/labels/codes";
import { openForUnit } from "./open";
import { addScannedUnit } from "@/lib/booking/pickup-changes";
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
  /** Free ones of the same item, to give instead of a unit still out on another booking. Not scanned yet. */
  others?: { itemId: string; unitId: string; shortCode: string }[];
  /** For the general Scan screen: what to offer next. */
  next?: UnitNext;
  bookingCode?: string;
  lost?: { since: string; reason: string | null };
  /** For a free unit: its page on the site, to start a booking for a customer at the counter. */
  bookHref?: string;
  /** The booking page the Scan screen opens by itself. */
  open?: string;
};

export type UnitNext =
  | { kind: "pickup"; code: string; customer: string; when: string }
  | { kind: "return"; code: string; customer: string; when: string; overdue: boolean }
  | { kind: "inspect"; code: string }
  | { kind: "maintenance"; reservationId: string; reason: string; until: string }
  | { kind: "available"; nextBooking: string | null }
  | { kind: "moving"; to: string; since: string }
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
  moving_to: string | null;
  moving_since: string | null;
  moving_block: string | null;
  products: { name: string } | { name: string }[] | null;
  /** Only when asked for (WHERE_SELECT). */
  booking_items?: UnitBooking[];
};

type UnitBooking = { id: string; item_status: string; inspected_at: string | null; bookings: unknown };

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
const unitName = (u: Unit) => one(u.products)?.name ?? "";
const UNIT_SELECT = "id, short_code, serial_number, product_id, location_id, active, archived_at, condition, lost_at, lost_reason, moving_to, moving_since, moving_block, products (name)";

/** The phone's clock, kept within a day of the server's (a wrong phone clock cannot rewrite history). */
function scanTime(input: ScanInput, now = new Date()): Date {
  const t = new Date(input.scannedAt);
  if (Number.isNaN(t.getTime()) || t.getTime() > now.getTime() + 5 * 60_000 || t.getTime() < now.getTime() - 86_400_000) return now;
  return t;
}

type Found = { kind: "unit"; unit: Unit; labelId: string | null } | { kind: "booking"; code: string } | { kind: "replaced" } | { kind: "unknown" };

/** What the scan needs to know about where the unit is, read together with the unit itself. */
const ON_BOOKINGS = "id, item_status, inspected_at, bookings!inner (code, status, pickup_at, return_at, customers (full_name), handovers (kind, completed_at))";
const WHERE_SELECT = `${UNIT_SELECT}, booking_items (${ON_BOOKINGS})`;

type OnBooking = { code: string; status: string; pickup_at: string; return_at: string; customers: unknown; handovers?: { kind: string; completed_at: string | null }[] | null };

/**
 * The bookings a unit is out on. Two or more when an earlier return was never finished: whoever
 * collected it last has it, so that booking comes first (owner, 25 Dec 2026).
 */
function outOn(items: UnitBooking[]): OnBooking[] {
  const taken = (b: OnBooking) => (b.handovers ?? []).find((h) => h.kind === "pickup")?.completed_at ?? "";
  return items
    .flatMap((i) => {
      const b = one(i.bookings as OnBooking | OnBooking[] | null);
      return b?.status === "picked_up" && i.item_status === "active" ? [b] : [];
    })
    .sort((x, y) => new Date(taken(y) || 0).getTime() - new Date(taken(x) || 0).getTime());
}

async function find(db: Db, raw: string, where = false): Promise<Found> {
  const select = where ? WHERE_SELECT : UNIT_SELECT;
  const target = parseScan(raw);
  if (!target) return { kind: "unknown" };
  if (target.kind === "booking") return { kind: "booking", code: target.code };
  if (target.kind === "short") {
    const { data } = await db.from("units").select(select).eq("short_code", target.code).maybeSingle();
    return data ? { kind: "unit", unit: data as unknown as Unit, labelId: null } : { kind: "unknown" };
  }
  const { data: label } = await db.from("unit_labels").select(`id, active, units (${select})`).eq("code", target.code).maybeSingle<{ id: string; active: boolean; units: Unit | Unit[] | null }>();
  if (!label) return { kind: "unknown" };
  if (!label.active) return { kind: "replaced" };
  const unit = one(label.units);
  return unit ? { kind: "unit", unit, labelId: label.id } : { kind: "unknown" };
}

type Save = {
  input: ScanInput;
  me: StaffSession;
  purpose: "lookup" | "pickup" | "return" | "prepare" | "stock" | "move";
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
export async function unitNow(db: Db, u: Unit, now = new Date(), settings?: Promise<{ graceHours: number }>): Promise<UnitNext> {
  if (u.lost_at) return { kind: "lost" };
  if (u.moving_to) return { kind: "moving", to: await placeName(db, u.moving_to), since: formatDayTime(new Date(u.moving_since ?? now)) };
  const items: UnitBooking[] =
    u.booking_items ??
    (
      await db
        .from("booking_items")
        .select(ON_BOOKINGS)
        .eq("unit_id", u.id)
        .in("bookings.status", ["confirmed", "picked_up", "returned"])
    ).data ??
    [];
  const rows = items.map((i) => ({ ...i, b: one(i.bookings as unknown as { code: string; status: string; pickup_at: string; return_at: string; customers: unknown }) }));
  const out = outOn(items)[0];
  if (out) return { kind: "return", code: out.code, customer: one(out.customers as { full_name: string } | null)?.full_name ?? "", when: formatDayTime(new Date(out.return_at)), overdue: statusKind({ status: "picked_up", pickupAt: out.pickup_at, returnAt: out.return_at }, (await (settings ?? getBookingSettings())).graceHours, now) === "overdue" };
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

/** Everything a look-up scan has to read, in one go. Reads only: started while the role is checked. */
export async function readLookup(input: ScanInput) {
  const [found, settings] = await Promise.all([find(createAdminClient(), input.raw, true), getBookingSettings()]);
  return { found, settings };
}

/**
 * The Scan screen: what is this, and what can I do with it? `later` (Next's `after`) lets a scan that
 * only opens a booking answer at once and be saved right after; every other scan is saved first.
 */
export async function lookupScan(me: StaffSession, input: ScanInput, read?: Awaited<ReturnType<typeof readLookup>>, later?: (work: () => Promise<void>) => void): Promise<ScanReply> {
  const db = createAdminClient();
  const m = t();
  // Booking pages are for the owner and staff only.
  const canOpen = me.role !== "partner";
  const { found, settings } = read ?? (await readLookup(input));
  const stop = common(found, me);
  if (stop) {
    await save(db, { input, me, purpose: "lookup", found, result: stop.result });
    return stop;
  }
  if (found.kind === "booking") {
    const { data: b } = await db.from("bookings").select("id, code").eq("code", found.code).maybeSingle();
    await save(db, { input, me, purpose: "lookup", found, result: b ? "booking" : "unknown", bookingId: b?.id });
    if (!b) return { tone: "bad", result: "unknown", title: m.unknown };
    return { tone: "good", result: "booking", title: fill(m.bookingFound, { code: b.code }), bookingCode: b.code, open: canOpen ? `/admin/bookings/${b.code}` : undefined };
  }
  if (found.kind !== "unit") return { tone: "bad", result: "unknown", title: m.unknown };
  const u = found.unit;
  const next = await unitNow(db, u, new Date(), Promise.resolve(settings));
  const open = canOpen ? openForUnit(next, u.short_code) : undefined;
  if (open && later) {
    const s: Save = { input, me, purpose: "lookup", found, result: "ok", detail: { state: next.kind } };
    // Saved under the scan's own id, so trying a second time can never save it twice.
    later(async () => void (await save(db, s).catch(() => save(db, s))));
    return { tone: "good", result: "ok", title: `${unitName(u)} · ${u.short_code}`, unit: unitRef(u), next, open };
  }
  const saved = await save(db, { input, me, purpose: "lookup", found, result: next.kind === "lost" ? "lost" : "ok", detail: { state: next.kind } });
  if (next.kind === "lost") {
    if (!saved.duplicate) await lostAlert(db, u, me);
    return { tone: "bad", result: "lost", title: fill(m.lostTitle, { unit: u.short_code }), detail: m.lostDetail, unit: unitRef(u), next, lost: { since: formatDayTime(new Date(u.lost_at!)), reason: u.lost_reason } };
  }
  let bookHref: string | undefined;
  if (next.kind === "available") {
    const { data: p } = await db.from("products").select("slug, published, archived_at, categories (slug)").eq("id", u.product_id).maybeSingle();
    const cat = one(p?.categories as { slug: string } | { slug: string }[] | null);
    if (p?.published && !p.archived_at && cat) bookHref = `/gear/${cat.slug}/${p.slug}`;
  }
  return { tone: "good", result: "ok", title: `${unitName(u)} · ${u.short_code}`, unit: unitRef(u), next, bookHref, open };
}

/**
 * Which pickup scans are already saved for this booking (to restore ticks and to check Finish).
 * An item added by scanning it at the counter counts as scanned; gear added on the booking page does not.
 */
export async function confirmedScans(booking: { id: string } | { code: string }, purpose: "pickup" | "return" | "prepare") {
  const { data } = await createAdminClient()
    .from("scan_events")
    .select("booking_item_id, unit_id, scanned_at, result, detail, bookings!inner (code)")
    .eq("id" in booking ? "booking_id" : "bookings.code", "id" in booking ? booking.id : booking.code)
    .eq("purpose", purpose)
    .in("result", ["ok", "added"])
    .order("scanned_at");
  return (data ?? []).flatMap((x) => {
    const added = x.result === "added";
    const item = (added ? (x.detail as { addedItem?: string } | null)?.addedItem : x.booking_item_id) as string | null | undefined;
    return item ? [{ booking_item_id: item, unit_id: x.unit_id as string, scanned_at: x.scanned_at as string, added }] : [];
  });
}

/**
 * Why a scanned unit can't go on this booking, in words staff can act on: when it's needed (and by
 * which booking), and which unit of the same item is free for the whole booking instead.
 * Returns null when the unit is free.
 */
/** "Maintenance or repair" / "Personal use or other" (a block's own reason, not the calendar's status name). */
function blockWhy(kind: string) {
  const c = getMessages().admin.calendar;
  return (c.blockKinds as Record<string, string>)[kind] ?? c.kinds[kind] ?? kind;
}

async function busyReply(db: Db, u: Unit, b: BookingView, from: Date, to: Date): Promise<ScanReply | null> {
  const m = t();
  const { data: rows } = await db.from("unit_reservations").select("unit_id, kind, period, bookings (code)").eq("active", true).overlaps("period", `[${from.toISOString()},${to.toISOString()})`);
  const mine = (rows ?? []).filter((r) => r.unit_id === u.id).map((r) => ({ ...r, range: parseRange(r.period as string) })).sort((x, y) => (x.range?.from.getTime() ?? 0) - (y.range?.from.getTime() ?? 0));
  if (!mine.length) return null;
  const first = mine[0];
  const code = one(first.bookings as unknown as { code: string } | null)?.code;
  const when = first.range && first.range.from > from ? formatDayTime(first.range.from) : m.busyAlready;
  const title = code
    ? fill(m.busyBooked, { unit: u.short_code, when, code })
    : fill(m.busyBlocked, { unit: u.short_code, when, what: blockWhy(first.kind as string) });

  const free = (await freeOnes(db, u, b, new Set((rows ?? []).map((r) => r.unit_id)))).map((x) => x.short_code);
  const detail = free.length ? fill(free.length === 1 ? m.busyFreeOne : m.busyFreeMany, { units: free.slice(0, 4).join(", ") }) : fill(m.busyNoneFree, { name: unitName(u) });
  return { tone: "bad", result: "busy", title, detail, unit: unitRef(u) };
}

/** Same item, same place, rentable, not on this booking and free for the whole time. `taken`: reserved for those dates. */
async function freeOnes(db: Db, u: Unit, b: BookingView, taken: Set<string>): Promise<{ id: string; short_code: string }[]> {
  const onBooking = new Set(b.items.map((i) => i.unitId));
  const { data: same } = await db
    .from("units")
    .select("id, short_code")
    .eq("product_id", u.product_id)
    .eq("location_id", u.location_id)
    .eq("active", true)
    .is("archived_at", null)
    .is("lost_at", null)
    .not("condition", "in", "(retired,needs_repair)")
    .neq("id", u.id)
    .order("short_code");
  // Also skip units out with a customer right now (picked up early, so not covered by their dates).
  const ids = (same ?? []).map((x) => x.id);
  const { data: outNow } = ids.length
    ? await db.from("booking_items").select("unit_id, bookings!inner (status)").in("unit_id", ids).eq("item_status", "active").eq("bookings.status", "picked_up")
    : { data: [] };
  const out = new Set((outNow ?? []).map((x) => x.unit_id));
  return (same ?? []).filter((x) => !taken.has(x.id) && !onBooking.has(x.id) && !out.has(x.id));
}

/** The same, for all of a booking's days and the prep time after. */
async function freeForBooking(db: Db, u: Unit, b: BookingView) {
  const end = new Date(new Date(b.returnAt).getTime() + (await getBookingSettings()).prepGapHours * 3_600_000);
  const { data, error } = await db.from("unit_reservations").select("unit_id").eq("active", true).overlaps("period", `[${b.pickupAt},${end.toISOString()})`);
  if (error) throw new Error(error.message);
  return freeOnes(db, u, b, new Set((data ?? []).map((r) => r.unit_id as string)));
}

/** The booking a unit is still out with, read with the unit itself (so the scan is not slower). */
function outWith(u: Unit): string | null {
  return outOn(u.booking_items ?? [])[0]?.code ?? null;
}

/** The unit scanned and what is already ticked, read together (while the booking loads). Reads only. */
export async function readBookingScan(code: string, purpose: "pickup" | "return", input: ScanInput) {
  const [found, done] = await Promise.all([find(createAdminClient(), input.raw, purpose === "pickup"), confirmedScans({ code }, purpose)]);
  return { found, done };
}

/** A scan during pickup or return of one booking. */
export async function bookingScan(me: StaffSession, b: BookingView, purpose: "pickup" | "return", input: ScanInput, read?: Awaited<ReturnType<typeof readBookingScan>>): Promise<ScanReply> {
  const db = createAdminClient();
  const m = t();
  const { found, done } = read ?? (await readBookingScan(b.code, purpose, input));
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
    if (saved.duplicate && saved.result === "ok" && saved.itemId) return { ...r, tone: r.bookingCode ? "warn" : "good", result: "ok", itemId: saved.itemId };
    if (r.result === "lost" && !saved.duplicate) await lostAlert(db, u, me);
    return { ...r, unit: ref };
  };

  if (u.lost_at) return reply({ tone: "bad", result: "lost", title: fill(m.lostTitle, { unit: u.short_code }), detail: m.lostDetail, lost: { since: formatDayTime(new Date(u.lost_at)), reason: u.lost_reason } });

  const item = b.items.find((i) => i.unitId === u.id);

  if (purpose === "pickup") {
    if (b.status !== "confirmed") return reply({ tone: "bad", result: "not_ready", title: m.notReadyPickup });
    if (item) {
      // Still out on another booking: its return was never finished. A warning only, never a stop (owner, 25 Dec 2026).
      const other = outWith(u);
      const others = other ? (await freeForBooking(db, u, b)).slice(0, 3).map((x) => ({ itemId: item.id, unitId: x.id, shortCode: x.short_code })) : [];
      const warning = other
        ? { title: fill(m.stillOut, { unit: u.short_code, code: other }), detail: `${m.stillOutHint} ${others.length ? m.stillOutFree : fill(m.stillOutNone, { name: ref.name })}`, bookingCode: other, others }
        : null;
      if (done.some((d) => d.booking_item_id === item.id && d.unit_id === u.id)) return reply({ tone: "warn", result: "already", title: fill(m.already, { unit: u.short_code }), itemId: item.id, ...warning }, null);
      if (warning) return reply({ tone: "warn", result: "ok", itemId: item.id, ...warning }, item.id, { stillOutWith: other });
      return reply({ tone: "good", result: "ok", title: `${ref.name} · ${u.short_code}`, itemId: item.id }, item.id);
    }
    // Not this booking's unit. Same model and free for the whole booking: offer a swap.
    // One not ticked yet comes first; a ticked one can still be changed for the one in staff's hands.
    const models = b.items.filter((i) => i.productId === u.product_id);
    const sameModel = models.find((i) => !done.some((d) => d.booking_item_id === i.id && d.unit_id === i.unitId)) ?? models[0];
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
    const busy = bk ? await busyReply(db, u, b, new Date(bk.pickup_at), new Date(new Date(bk.return_at).getTime() + gapH * 3_600_000)) : null;
    if (busy) return reply(busy);
    return reply({ tone: "warn", result: "swap_possible", title: fill(m.swapOffer, { unit: u.short_code, other: sameModel.shortCode ?? sameModel.serial ?? "" }), swap: { itemId: sameModel.id, unitId: u.id, clientId: input.clientId, shortCode: u.short_code } });
  }

  // Return
  if (b.status !== "picked_up") return reply({ tone: "bad", result: "not_out", title: m.notOut });
  if (item) {
    if (item.itemStatus !== "active" || done.some((d) => d.booking_item_id === item.id && d.unit_id === u.id)) return reply({ tone: "warn", result: "already", title: fill(m.already, { unit: u.short_code }), itemId: item.itemStatus === "active" ? item.id : undefined });
    return reply({ tone: "good", result: "ok", title: `${ref.name} · ${u.short_code}`, itemId: item.id }, item.id);
  }
  const now = await unitNow(db, u);
  if (now.kind === "return" || now.kind === "pickup") return reply({ tone: "bad", result: "other_booking", title: fill(m.otherBooking, { unit: u.short_code, code: now.code }), detail: m.neverMix, bookingCode: now.kind === "return" ? now.code : undefined });
  return reply({ tone: "bad", result: "not_on_booking", title: fill(m.notOnBooking, { unit: u.short_code, code: b.code }) });
}

/**
 * "Add gear" at pickup: the scanned unit itself is added to the booking (owner request, 20 Dec
 * 2026), after the same checks as any pickup scan. The scan is saved with the booking but not
 * linked to the new item, so an item added by mistake can still be taken off before pickup ends.
 */
export async function addByScan(me: StaffSession, b: BookingView, input: ScanInput): Promise<ScanReply> {
  const db = createAdminClient();
  const m = t();
  // Sent again after a dropped connection: answer from the first time, never add twice.
  const { data: before } = await db.from("scan_events").select("result, detail").eq("client_id", input.clientId).maybeSingle();
  if (before) return before.result === "added" ? { tone: "good", result: "added", title: String((before.detail as { title?: string })?.title ?? m.addedTitle) } : { tone: "bad", result: before.result, title: m.addFailed };

  const found = await find(db, input.raw);
  const stop = common(found, me);
  if (stop || found.kind !== "unit") {
    const r = stop ?? { tone: "bad" as const, result: "booking_qr", title: m.bookingQrHere };
    await save(db, { input, me, purpose: "pickup", found, result: r.result, bookingId: b.id, detail: { add: true } });
    return r;
  }
  const u = found.unit;
  const ref = unitRef(u);
  const reply = async (r: ScanReply, detail: Record<string, unknown> = {}): Promise<ScanReply> => {
    await save(db, { input, me, purpose: "pickup", found, result: r.result, bookingId: b.id, detail: { add: true, ...detail } });
    return { ...r, unit: ref };
  };

  if (u.lost_at) return reply({ tone: "bad", result: "lost", title: fill(m.lostTitle, { unit: u.short_code }), detail: m.lostDetail });
  if (b.status !== "confirmed") return reply({ tone: "bad", result: "not_ready", title: m.notReadyPickup });
  if (b.items.some((i) => i.unitId === u.id)) return reply({ tone: "warn", result: "already", title: fill(m.alreadyOnBooking, { unit: u.short_code }) });
  const now = await unitNow(db, u);
  if (now.kind === "return") return reply({ tone: "bad", result: "with_customer", title: fill(m.withCustomer, { unit: u.short_code, code: now.code }) });
  if (now.kind === "maintenance") return reply({ tone: "bad", result: "maintenance", title: fill(m.inMaintenance, { unit: u.short_code }), detail: now.reason });
  if (now.kind === "inspect") return reply({ tone: "bad", result: "not_inspected", title: fill(m.notInspected, { unit: u.short_code, code: now.code }) });
  if (!u.active || u.archived_at || ["retired", "needs_repair"].includes(u.condition)) return reply({ tone: "bad", result: "not_rentable", title: fill(m.notRentable, { unit: u.short_code }) });
  const { data: bk } = await db.from("bookings").select("pickup_at, return_at, location_id").eq("id", b.id).single();
  if (bk && bk.location_id !== u.location_id) return reply({ tone: "bad", result: "other_location", title: m.otherLocation });
  const gapH = (await getBookingSettings()).prepGapHours;
  const busy = bk ? await busyReply(db, u, b, new Date(bk.pickup_at), new Date(new Date(bk.return_at).getTime() + gapH * 3_600_000)) : null;
  if (busy) return reply(busy);

  const r = await addScannedUnit(b, me, u.id);
  if (!r.ok) {
    const title = r.error === "unavailable" ? fill(m.busy, { unit: u.short_code, what: "" }) : r.error === "not_rentable" ? fill(m.notRentable, { unit: u.short_code }) : m.addFailed;
    return reply({ tone: "bad", result: `add_${r.error}`, title });
  }
  const title = fill(m.addedTitle2, { name: r.name, unit: u.short_code });
  const detail = fill(m.addedDetail, { rental: formatRs(r.line), deposit: depositText(r.deposit) });
  return reply({ tone: "good", result: "added", title, detail }, { title, addedItem: r.itemId, rental: r.line, deposit: r.deposit });
}

/** "Use this one instead": the swap still has to pass the database's double-booking check. */
export async function swapToScanned(me: StaffSession, b: BookingView, itemId: string, unitId: string, scanned = true): Promise<ScanReply> {
  const db = createAdminClient();
  const m = t();
  const item = b.items.find((i) => i.id === itemId);
  if (!item || b.status !== "confirmed") return { tone: "bad", result: "swap_failed", title: m.swapFailed };
  const { data: u } = await db.from("units").select(UNIT_SELECT).eq("id", unitId).maybeSingle();
  if (!u || (u as Unit).product_id !== item.productId) return { tone: "bad", result: "swap_failed", title: m.swapFailed };
  // Chosen from the list, not in staff's hands yet: it must still be free now, and it is scanned next.
  if (!scanned && !(item.unitId && (await freeForBooking(db, { ...(u as Unit), id: item.unitId }, b)).some((x) => x.id === unitId))) return { tone: "bad", result: "swap_failed", title: fill(m.busy, { unit: (u as Unit).short_code, what: "" }) };
  const { error } = await db.rpc("swap_unit", { p_item: itemId, p_unit: unitId, p_by: me.userId });
  if (error) return { tone: "bad", result: "swap_failed", title: error.message === "unavailable" ? fill(m.busy, { unit: (u as Unit).short_code, what: "" }) : m.swapFailed };
  if (!scanned) return { tone: "warn", result: "swapped", title: fill(m.swapped, { unit: (u as Unit).short_code }), detail: fill(m.swappedScan, { unit: (u as Unit).short_code }), itemId, unit: unitRef(u as Unit) };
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

async function placeName(db: Db, id: string): Promise<string> {
  const { data } = await db.from("locations").select("name").eq("id", id).maybeSingle();
  return data?.name ?? "";
}

/**
 * Move between our places (docs/addon-qr-whatsapp.md, "Other scan jobs"). First scan: the unit
 * leaves for `toId` and is blocked from bookings while on the way. Next scan (anywhere): it has
 * arrived, its place changes and it can be booked there. Gear with a customer, needed for a
 * booking, or in maintenance cannot be moved.
 */
export async function moveScan(me: StaffSession, toId: string, input: ScanInput): Promise<ScanReply> {
  const db = createAdminClient();
  const m = t();
  const found = await find(db, input.raw);
  const stop = common(found, me);
  if (stop || found.kind !== "unit") {
    const r = stop ?? { tone: "bad" as const, result: "booking_qr", title: m.unitOnly };
    await save(db, { input, me, purpose: "move", found, result: r.result });
    return r;
  }
  const u = found.unit;
  const ref = unitRef(u);
  const refuse = async (result: string, title: string, detail?: string) => {
    await save(db, { input, me, purpose: "move", found, result, detail: { to: toId } });
    return { tone: "bad" as const, result, title, detail, unit: ref };
  };

  // Arriving: this unit was scanned out earlier.
  if (u.moving_to) {
    const to = await placeName(db, u.moving_to);
    const saved = await save(db, { input, me, purpose: "move", found, result: "arrived", detail: { from: u.location_id, to: u.moving_to } });
    if (saved.duplicate) return { tone: "warn", result: "arrived", title: fill(m.moveArrived, { unit: u.short_code, place: to }), unit: ref };
    if (u.moving_block) await db.rpc("end_unit_block", { p_reservation: u.moving_block, p_cost: null, p_notes: null });
    const { error } = await db.from("units").update({ location_id: u.moving_to, moving_to: null, moving_since: null, moving_block: null }).eq("id", u.id).eq("moving_to", u.moving_to);
    if (error) throw new Error(error.message);
    await db.from("audit_log").insert({ actor_id: me.userId, action: "unit.move_arrived", entity: "units", entity_id: u.id, details: { from: u.location_id, to: u.moving_to } });
    return { tone: "good", result: "arrived", title: fill(m.moveArrived, { unit: u.short_code, place: to }), detail: m.moveArrivedHint, unit: ref };
  }

  // Leaving.
  const { data: dest } = await db.from("locations").select("id, name, active").eq("id", toId).maybeSingle();
  if (!dest?.active) return refuse("bad_place", m.movePickPlace);
  if (u.location_id === dest.id) return refuse("same_place", fill(m.moveSamePlace, { unit: u.short_code, place: dest.name }));
  if (u.lost_at) return refuse("lost", fill(m.lostTitle, { unit: u.short_code }));
  const now = await unitNow(db, u);
  if (now.kind === "return") return refuse("with_customer", fill(m.moveWithCustomer, { unit: u.short_code, code: now.code }));
  if (now.kind === "inspect") return refuse("inspect", fill(m.moveInspect, { unit: u.short_code, code: now.code }));
  if (now.kind === "maintenance") return refuse("maintenance", fill(m.moveMaintenance, { unit: u.short_code }));
  // Bookings are collected at a place, so a unit with any booking still to come stays where it is.
  const { data: ahead } = await db.from("unit_reservations").select("period, kind, bookings (code)").eq("unit_id", u.id).eq("active", true).in("kind", ["rental", "hold"]);
  const next = (ahead ?? [])
    .map((r) => ({ range: parseRange(r.period as string), code: one(r.bookings as unknown as { code: string } | null)?.code ?? "" }))
    .filter((r) => r.range && r.range.to > new Date())
    .sort((a, b) => a.range!.from.getTime() - b.range!.from.getTime())[0];
  if (next) return refuse("booked", fill(m.moveBooked, { unit: u.short_code, code: next.code, when: formatDayTime(next.range!.from) }), m.moveBookedHint);

  const from = new Date();
  const { data: block, error } = await db.rpc("add_unit_block", {
    p_unit: u.id,
    p_kind: "block",
    p_from: from.toISOString(),
    p_to: new Date(from.getTime() + 30 * 86_400_000).toISOString(),
    p_reason: fill(m.moveReason, { place: dest.name }),
    p_by: me.userId,
  });
  if (error) return refuse("unavailable", fill(m.moveBooked, { unit: u.short_code, code: error.details ?? "", when: "" }), m.moveBookedHint);
  const { error: upd } = await db.from("units").update({ moving_to: dest.id, moving_since: from.toISOString(), moving_block: block as string }).eq("id", u.id).is("moving_to", null);
  if (upd) {
    await db.rpc("end_unit_block", { p_reservation: block as string, p_cost: null, p_notes: null });
    throw new Error(upd.message);
  }
  await save(db, { input, me, purpose: "move", found, result: "sent", detail: { from: u.location_id, to: dest.id } });
  await db.from("audit_log").insert({ actor_id: me.userId, action: "unit.move_sent", entity: "units", entity_id: u.id, details: { from: u.location_id, to: dest.id } });
  return { tone: "good", result: "sent", title: fill(m.moveSent, { unit: u.short_code, place: dest.name }), detail: m.moveSentHint, unit: ref };
}

export { find as findScanTarget };
