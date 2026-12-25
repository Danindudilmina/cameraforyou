import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { one } from "@/lib/cn";
import { colomboDateKey, colomboDateTime } from "@/lib/format";
import { addDays } from "@/lib/dates";
import { parseRange } from "@/lib/booking/range";
import { getBookingSettings } from "@/lib/booking/quote";
import type { BookingStatus } from "@/lib/booking/service";
import { statusKind, type StatusKind } from "@/lib/booking/status-look";

/*
 * Data for the admin Calendar (units down the side, days across). Kept apart from the page so the
 * development-only preview (/design/calendar) shows exactly the same screen with DEMO data.
 */

export type CalKind = StatusKind;

export type CalBar = {
  id: string;
  unitId: string;
  kind: CalKind;
  from: Date;
  to: Date;
  /** Customer's first name, or the block note. */
  who: string;
  code: string | null;
  href: string | null;
  reason: string | null;
  blockId: string | null;
};

export type CalUnit = { id: string; short: string; full: string; place: string };
export type CalProduct = { name: string; units: CalUnit[] };

export type CalParams = {
  from: string;
  day: string;
  /** Days shown across (1 to MAX_SPAN). */
  span: number;
  place: string | null;
  busyOnly: boolean;
  /** Phones list only gear with a booking that day; this adds the free gear too. */
  showFree: boolean;
};

export type CalendarData = {
  p: CalParams;
  todayKey: string;
  now: Date;
  days: string[];
  start: Date;
  end: Date;
  dayStart: Date;
  dayEnd: Date;
  places: { slug: string; name: string }[];
  products: CalProduct[];
  bars: CalBar[];
  /** Every unit (for the Block form), whatever the filters. */
  allUnits: { id: string; label: string }[];
};

export const MAX_SPAN = 42;

const isKey = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function parseCalParams(sp: Record<string, string | string[] | undefined>, todayKey: string): CalParams {
  return {
    from: isKey(sp.from) ? sp.from : todayKey,
    day: isKey(sp.day) ? sp.day : todayKey,
    span: typeof sp.span === "string" && /^\d{1,2}$/.test(sp.span) && Number(sp.span) >= 1 && Number(sp.span) <= MAX_SPAN ? Number(sp.span) : 7,
    place: typeof sp.place === "string" && /^[a-z-]{1,40}$/.test(sp.place) ? sp.place : null,
    busyOnly: sp.busy === "1",
    showFree: sp.free === "1",
  };
}

/** "Canon EOS R6 #1" under the heading "Canon EOS R6 (DEMO)" becomes "#1". */
export function shortUnitName(product: string, label: string | null, serial: string): string {
  const name = label?.trim() || serial;
  const base = product.replace(/\s*\(DEMO\)\s*$/i, "").trim();
  if (base && name.toLowerCase().startsWith(base.toLowerCase())) {
    const rest = name.slice(base.length).trim();
    if (rest) return rest;
  }
  return name;
}

export async function loadCalendar(sp: Record<string, string | string[] | undefined>): Promise<CalendarData> {
  const now = new Date();
  const todayKey = colomboDateKey(now);
  const p = parseCalParams(sp, todayKey);
  const start = colomboDateTime(p.from, 0);
  const end = colomboDateTime(addDays(p.from, p.span), 0);
  const dayStart = colomboDateTime(p.day, 0);
  const dayEnd = colomboDateTime(addDays(p.day, 1), 0);
  const winStart = new Date(Math.min(start.getTime(), dayStart.getTime()));
  const winEnd = new Date(Math.max(end.getTime(), dayEnd.getTime()));

  const db = createAdminClient();
  const { graceHours } = await getBookingSettings();
  const [{ data: units, error: unitsError }, { data: res, error: resError }, { data: locs }] = await Promise.all([
    db.from("units").select("id, serial_number, label, products (name), locations!units_location_id_fkey (slug, name)").eq("active", true).is("archived_at", null).order("created_at"),
    db
      .from("unit_reservations")
      .select("id, unit_id, kind, period, reason, bookings (code, status, pickup_at, return_at, customers (full_name))")
      .eq("active", true)
      .overlaps("period", `[${winStart.toISOString()},${winEnd.toISOString()})`),
    db.from("locations").select("slug, name").eq("active", true).order("name"),
  ]);

  if (unitsError || resError) throw new Error(`Calendar could not load: ${(unitsError ?? resError)!.message}`);
  const places = locs ?? [];
  const place = p.place && places.some((l) => l.slug === p.place) ? p.place : null;
  const params = { ...p, place };

  const bars: CalBar[] = (res ?? []).map((r) => {
    const range = parseRange(r.period as string);
    const b = one(r.bookings);
    const fullName = one(b?.customers)?.full_name?.trim() ?? "";
    return {
      id: r.id,
      unitId: r.unit_id,
      kind: b ? statusKind({ status: b.status as BookingStatus, pickupAt: b.pickup_at, returnAt: b.return_at }, graceHours, now) : r.kind === "maintenance" ? "maintenance" : "block",
      from: range?.from ?? new Date(0),
      to: range?.to ?? new Date(0),
      who: b ? fullName.split(/\s+/)[0] || b.code : (r.reason ?? ""),
      code: b?.code ?? null,
      href: b ? `/admin/bookings/${b.code}` : null,
      reason: r.reason,
      blockId: b ? null : r.id,
    };
  });

  const rows = (units ?? []).map((u) => {
    const product = one(u.products)?.name ?? "";
    const loc = one(u.locations);
    return {
      id: u.id,
      product,
      placeSlug: loc?.slug ?? "",
      unit: { id: u.id, short: shortUnitName(product, u.label, u.serial_number), full: u.label?.trim() || u.serial_number, place: loc?.name ?? "" },
    };
  });
  const allUnits = rows
    .map((r) => ({ id: r.id, label: `${r.product} · ${r.unit.short}${places.length > 1 && r.unit.place ? ` (${r.unit.place})` : ""}` }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const busy = new Set(bars.filter((b) => b.to > start && b.from < end).map((b) => b.unitId));
  const byProduct = new Map<string, CalUnit[]>();
  for (const r of rows) {
    if (place && r.placeSlug !== place) continue;
    if (params.busyOnly && !busy.has(r.id)) continue;
    byProduct.set(r.product, [...(byProduct.get(r.product) ?? []), r.unit]);
  }
  const products = [...byProduct.entries()]
    .map(([name, us]) => ({ name, units: us.sort((a, b) => a.place.localeCompare(b.place) || a.short.localeCompare(b.short, undefined, { numeric: true })) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const days = Array.from({ length: p.span }, (_, i) => addDays(p.from, i));
  return { p: params, todayKey, now, days, start, end, dayStart, dayEnd, places, products, bars, allUnits };
}
