import "server-only";
import { unavailableSearches, type SearchRow } from "@/lib/search-words";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  bookingsByMonth,
  depositsHeld,
  incomeByMonth,
  lastMonths,
  unitUse,
  type BookingRow,
  type ItemRow,
  type PaymentRow,
  type UnitRow,
} from "@/lib/reports";

export const REPORT_RANGES = [3, 6, 12] as const;
export type ReportRange = (typeof REPORT_RANGES)[number];

export function pickRange(raw: unknown): ReportRange {
  const n = Number(raw);
  return (REPORT_RANGES as readonly number[]).includes(n) ? (n as ReportRange) : 6;
}

type Db = ReturnType<typeof createAdminClient>;

/** Reads every row (Supabase sends at most 1000 at a time). */
async function all<T>(make: (db: Db) => { range: (a: number, b: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }> }): Promise<T[]> {
  const db = createAdminClient();
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await make(db).range(from, from + 999);
    if (error) throw new Error(`Report data: ${error.message}`);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return out;
  }
}

/** Everything the Reports page and its CSV files need. Owner only (checked by the caller). */
export async function loadReports(range: ReportRange, now = new Date()) {
  const months = lastMonths(now, range);
  const since = new Date(Date.UTC(Number(months[0].slice(0, 4)), Number(months[0].slice(5)) - 1, 1) - 6 * 3_600_000).toISOString();
  const inRangeAlert = (at: string) => at >= since;

  const [payments, bookings, items, units, alerts, searches] = await Promise.all([
    all<PaymentRow>((db) => db.from("payments").select("kind, method, amount, status, created_at, booking_id").order("created_at")),
    all<BookingRow & { charged_days: number; customers: { full_name: string } | null }>((db) =>
      db.from("bookings").select("id, code, status, created_at, pickup_at, rental_fee, charged_days, is_demo, customers (full_name)").order("created_at"),
    ),
    all<ItemRow>((db) => db.from("booking_items").select("unit_id, line_total, booking_id").not("unit_id", "is", null)),
    all<{ id: string; serial_number: string; label: string | null; short_code: string | null; purchase_cost: number | null; archived_at: string | null; products: { name: string } | null; locations: { name: string } | null }>(
      (db) => db.from("units").select("id, serial_number, label, short_code, purchase_cost, archived_at, products (name), locations!location_id (name)").order("id"),
    ),
    all<{ product_id: string; created_at: string; notified_at: string | null; products: { name: string } | null }>((db) =>
      db.from("availability_alerts").select("product_id, created_at, notified_at, products (name)").order("created_at"),
    ),
    all<SearchRow & { created_at: string }>((db) => db.from("search_log").select("words, results, available, created_at").gte("created_at", since).order("id")),
  ]);
  // Most searched but unavailable: we had none, or none free for the dates.
  const searched = unavailableSearches(searches);
  // Gear people wanted but found booked out ("tell me when it's free" requests in the period).
  const askedBy = new Map<string, { product: string; asked: number; told: number }>();
  for (const a of alerts.filter((x) => inRangeAlert(x.created_at))) {
    const row = askedBy.get(a.product_id) ?? { product: a.products?.name ?? "", asked: 0, told: 0 };
    row.asked++;
    if (a.notified_at) row.told++;
    askedBy.set(a.product_id, row);
  }
  const wanted = [...askedBy.values()].sort((a, b) => b.asked - a.asked || a.product.localeCompare(b.product));

  const inRange = (at: string) => at >= since;
  const income = incomeByMonth(payments.filter((p) => inRange(p.created_at)), months);
  const bookingMonths = bookingsByMonth(bookings.filter((b) => inRange(b.created_at)), months);

  const rangeBookings = new Map(bookings.filter((b) => inRange(b.pickup_at)).map((b) => [b.id, { status: b.status, charged_days: b.charged_days }]));
  const unitRows: UnitRow[] = units
    .filter((u) => !u.archived_at)
    .map((u) => ({
      id: u.id,
      label: [u.short_code, u.label || u.serial_number].filter(Boolean).join(" · "),
      product: u.products?.name ?? "",
      place: u.locations?.name ?? "",
      purchase_cost: u.purchase_cost,
    }));
  const use = unitUse(unitRows, items, rangeBookings);

  const allBookings = new Map(bookings.map((b) => [b.id, { code: b.code, customer: b.customers?.full_name ?? "", status: b.status, rental_fee: b.rental_fee }]));
  const deposits = depositsHeld(payments, allBookings);

  return {
    months,
    income,
    bookings: bookingMonths,
    use,
    deposits,
    wanted,
    searched,
    hasDemo: bookings.some((b) => b.is_demo),
    totals: {
      income: income.reduce((n, m) => n + m.income, 0),
      bookings: bookingMonths.reduce((n, m) => n + m.made, 0),
      cancelled: bookingMonths.reduce((n, m) => n + m.cancelled + m.noShow, 0),
      depositsHeld: deposits.reduce((n, d) => n + d.held, 0),
    },
  };
}

export type Reports = Awaited<ReturnType<typeof loadReports>>;
