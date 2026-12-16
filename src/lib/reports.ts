/**
 * Reports (spec 11). Pure functions over plain rows, whole rupees, tested in reports.test.ts.
 * Deposits are money owed back: they are never income.
 */
import { moneyState, type LedgerLine } from "@/lib/booking/counter";

const TZ = "Asia/Colombo";

/** "2026-12" for a time, in Colombo. */
export function monthKey(at: string | Date): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" }).formatToParts(new Date(at));
  return `${p.find((x) => x.type === "year")!.value}-${p.find((x) => x.type === "month")!.value}`;
}

/** The last `n` month keys up to and including `now`'s month, oldest first. */
export function lastMonths(now: Date, n: number): string[] {
  const [y, m] = monthKey(now).split("-").map(Number);
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

export type PaymentRow = LedgerLine & { created_at: string; booking_id: string | null };

/** What one ledger line adds to income: rental money and charges in, refunds out, deposits nothing. */
export function incomeOf(l: LedgerLine): number {
  if (l.status !== "confirmed") return 0;
  if (l.kind === "advance" || l.kind === "balance" || l.kind === "late_fee" || l.kind === "damage_charge") return l.amount;
  if (l.kind === "refund") return -l.amount;
  return 0; // deposit_in, deposit_out
}

export type IncomeMonth = { month: string; rental: number; charges: number; refunds: number; income: number };

export function incomeByMonth(rows: PaymentRow[], months: string[]): IncomeMonth[] {
  const by = new Map(months.map((m) => [m, { month: m, rental: 0, charges: 0, refunds: 0, income: 0 }]));
  for (const r of rows) {
    const row = by.get(monthKey(r.created_at));
    if (!row || r.status !== "confirmed") continue;
    if (r.kind === "advance" || r.kind === "balance") row.rental += r.amount;
    else if (r.kind === "late_fee" || r.kind === "damage_charge") row.charges += r.amount;
    else if (r.kind === "refund") row.refunds += r.amount;
    row.income += incomeOf(r);
  }
  return [...by.values()];
}

export type BookingRow = { id: string; code: string; status: string; created_at: string; pickup_at: string; rental_fee: number; is_demo?: boolean };

const CANCELLED = new Set(["cancelled", "no_show", "rejected", "expired"]);
const GOING_AHEAD = new Set(["confirmed", "picked_up", "returned", "closed"]);

export type BookingMonth = { month: string; made: number; goingAhead: number; cancelled: number; noShow: number; expiredOrRejected: number };

/** Bookings by the month they were made in. "Cancelled" = cancelled by customer or by us. */
export function bookingsByMonth(rows: BookingRow[], months: string[]): BookingMonth[] {
  const by = new Map(months.map((m) => [m, { month: m, made: 0, goingAhead: 0, cancelled: 0, noShow: 0, expiredOrRejected: 0 }]));
  for (const b of rows) {
    const row = by.get(monthKey(b.created_at));
    if (!row) continue;
    row.made++;
    if (GOING_AHEAD.has(b.status)) row.goingAhead++;
    else if (b.status === "cancelled") row.cancelled++;
    else if (b.status === "no_show") row.noShow++;
    else if (CANCELLED.has(b.status)) row.expiredOrRejected++;
  }
  return [...by.values()];
}

export type ItemRow = { unit_id: string | null; line_total: number; booking_id: string };
export type UnitRow = { id: string; label: string; product: string; place: string; purchase_cost: number | null };
export type UnitUse = UnitRow & { rentals: number; days: number; earned: number; paidBackPercent: number | null };

/**
 * How often each unit went out and what it earned, from bookings that went ahead
 * (picked up, returned or closed). "Paid back" = earned ÷ purchase cost.
 */
export function unitUse(units: UnitRow[], items: ItemRow[], bookings: Map<string, { status: string; charged_days: number }>): UnitUse[] {
  const by = new Map(units.map((u) => [u.id, { ...u, rentals: 0, days: 0, earned: 0, paidBackPercent: null as number | null }]));
  for (const it of items) {
    const b = bookings.get(it.booking_id);
    const u = it.unit_id ? by.get(it.unit_id) : undefined;
    if (!u || !b || !["picked_up", "returned", "closed"].includes(b.status)) continue;
    u.rentals++;
    u.days += b.charged_days;
    u.earned += it.line_total;
  }
  for (const u of by.values()) u.paidBackPercent = u.purchase_cost ? Math.round((u.earned / u.purchase_cost) * 100) : null;
  return [...by.values()].sort((a, b) => b.rentals - a.rentals || b.earned - a.earned || a.label.localeCompare(b.label));
}

export type DepositHeld = { booking_id: string; code: string; customer: string; status: string; held: number };

/** Deposits still held now, booking by booking (money owed back, never income). */
export function depositsHeld(payments: PaymentRow[], bookings: Map<string, { code: string; customer: string; status: string; rental_fee: number }>): DepositHeld[] {
  const lines = new Map<string, LedgerLine[]>();
  for (const p of payments) {
    if (!p.booking_id) continue;
    const list = lines.get(p.booking_id) ?? [];
    list.push(p);
    lines.set(p.booking_id, list);
  }
  const out: DepositHeld[] = [];
  for (const [id, list] of lines) {
    const b = bookings.get(id);
    if (!b) continue;
    const held = moneyState(b.rental_fee, list).depositHeld;
    if (held > 0) out.push({ booking_id: id, code: b.code, customer: b.customer, status: b.status, held });
  }
  return out.sort((a, b) => b.held - a.held);
}

/** CSV text: quotes every cell that needs it; a BOM so Excel reads it as UTF-8. */
export function toCsv(header: string[], rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    const s = v === null ? "" : String(v);
    // Stop spreadsheet formulas from running ("=", "+", "-", "@" at the start of text).
    const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
