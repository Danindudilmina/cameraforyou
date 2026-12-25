import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn, one } from "@/lib/cn";
import { formatDayTime, formatRs } from "@/lib/format";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { BookingStatusLabel } from "@/components/admin/BookingStatusLabel";
import { TitleRow } from "@/components/admin/TitleRow";
import { getBookingSettings } from "@/lib/booking/quote";
import { inputClass } from "@/components/ui/styles";
import { AutoSubmitSelect } from "@/components/admin/AutoSubmit";
import { SearchField } from "@/components/ui/SearchField";
import { moneyState, type LedgerLine } from "@/lib/booking/counter";
import { gearNames } from "@/lib/gear-names";
import { lateBy } from "@/lib/late";
import { STATUS_LOOK, statusKind, TONE_TEXT } from "@/lib/booking/status-look";
import type { BookingStatus } from "@/lib/booking/service";

export const instant = false;
export const metadata: Metadata = { title: "Bookings" };

type Named = { name: string } | { name: string }[] | null;
type Row = {
  code: string;
  status: BookingStatus;
  pickup_at: string;
  return_at: string;
  rental_fee: number;
  is_demo: boolean;
  customers: { full_name: string } | { full_name: string }[] | null;
  locations: Named;
  booking_items: { products: Named }[] | null;
  payments: LedgerLine[] | null;
};

const SELECT = "code, status, pickup_at, return_at, rental_fee, is_demo, customers (full_name), locations (name), booking_items (products (name)), payments (kind, method, amount, status, corrects:corrects_payment_id)";
/** Bookings that still need something: shown however old they are. */
const OPEN: BookingStatus[] = ["awaiting_review", "awaiting_payment", "payment_review", "confirmed", "picked_up", "returned"];

const STATUSES: BookingStatus[] = ["awaiting_review", "awaiting_payment", "payment_review", "confirmed", "picked_up", "returned", "closed", "cancelled", "rejected", "expired", "no_show"];

async function search(q: string, status: string | null): Promise<Row[]> {
  const db = createAdminClient();
  const term = q.replace(/[%_,()*]/g, " ").trim();
  const digits = term.replace(/\D/g, "");
  const ids = new Set<string>();
  if (term) {
    const [{ data: byCode }, { data: people }, { data: gear }] = await Promise.all([
      db.from("bookings").select("id").ilike("code", `%${term}%`).limit(50),
      db.from("customers").select("id").or(`full_name.ilike.%${term}%,email.ilike.%${term}%${digits.length >= 4 ? `,phone.ilike.%${digits.slice(-9)}%` : ""}`).limit(50),
      db.from("products").select("id").ilike("name", `%${term}%`).limit(50),
    ]);
    for (const r of byCode ?? []) ids.add(r.id);
    if (people?.length) for (const r of (await db.from("bookings").select("id").in("customer_id", people.map((p) => p.id)).limit(100)).data ?? []) ids.add(r.id);
    if (gear?.length) for (const r of (await db.from("booking_items").select("booking_id").in("product_id", gear.map((p) => p.id)).limit(200)).data ?? []) ids.add(r.booking_id);
    if (!ids.size) return [];
  }
  let query = db.from("bookings").select(SELECT).neq("status", "held");
  if (term) query = query.in("id", [...ids]);
  if (status) query = query.eq("status", status);
  const { data } = await query.order("pickup_at", { ascending: false }).limit(100);
  return (data ?? []) as Row[];
}

export default async function AdminBookingsPage({ searchParams }: PageProps<"/admin/bookings">) {
  const me = await requireStaff(["owner", "staff"]);
  const t = getMessages();
  const a = t.admin.bookings;
  const x = t.admin.extra;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const status = typeof sp.status === "string" && (STATUSES as string[]).includes(sp.status) ? sp.status : null;
  const filtering = Boolean(q || status);
  const { graceHours } = await getBookingSettings();
  const now = new Date();
  // One row: search box, then status on the right (applies at once) (owner, 22 Dec 2026).
  const searchForm = (
    <form className="flex flex-col gap-3" role="search">
      <div className="flex gap-2">
        <SearchField name="q" defaultValue={q} label={x.search} submit={x.searchGo} placeholder={x.searchHint} />
        <label htmlFor="admin-bookings-status" className="sr-only">
          {x.statusFilter}
        </label>
        {/* Phones: small until a status is chosen, so the search box keeps its room. */}
        <div className={`${status ? "w-40" : "w-28"} shrink-0 sm:w-52`}>
          <AutoSubmitSelect id="admin-bookings-status" name="status" defaultValue={status ?? ""} className={inputClass}>
            <option value="">{x.allStatuses}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {a.status[s]}
              </option>
            ))}
          </AutoSubmitSelect>
        </div>
      </div>
      {filtering && (
        <Link href="/admin/bookings" className="flex min-h-11 w-fit items-center font-medium underline underline-offset-4">
          {x.clearFilters}
        </Link>
      )}
    </form>
  );
  if (filtering) {
    const found = await search(q, status);
    return (
      <div className="flex flex-col gap-4 md:gap-6">
        <TitleRow title={a.title} />
        {searchForm}
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-bold">
            {x.results} <span className="text-muted">({found.length})</span>
          </h2>
          {found.length === 0 ? <p className="text-muted">{x.noResults}</p> : <RowList rows={found} graceHours={graceHours} now={now} />}
        </section>
      </div>
    );
  }
  // Server-checked above; partners and customers never reach this page.
  const db = createAdminClient();
  const [{ data: open }, { data: ended }] = await Promise.all([
    db.from("bookings").select(SELECT).in("status", OPEN).order("pickup_at", { ascending: true }).limit(300),
    db
      .from("bookings")
      .select(SELECT)
      .in("status", ["expired", "rejected", "cancelled", "no_show", "closed"])
      .gte("pickup_at", new Date(now.getTime() - 30 * 86_400_000).toISOString())
      .order("pickup_at", { ascending: false })
      .limit(20),
  ]);
  const rows = (open ?? []) as Row[];
  const kind = (r: Row) => statusKind({ status: r.status, pickupAt: r.pickup_at, returnAt: r.return_at }, graceHours, now);
  const byReturn = (l: Row[]) => [...l].sort((p, q) => p.return_at.localeCompare(q.return_at));
  // The most urgent first; each group is one step of a booking.
  const groups: { title: string; rows: Row[]; empty?: string }[] = [
    { title: a.requests, rows: rows.filter((r) => (r.status === "awaiting_review" && me.role === "owner") || r.status === "payment_review"), empty: a.noRequests },
    { title: a.groupOverdue, rows: byReturn(rows.filter((r) => kind(r) === "overdue")) },
    { title: a.missed, rows: rows.filter((r) => kind(r) === "missed") },
    { title: a.groupBack, rows: byReturn(rows.filter((r) => r.status === "returned")) },
    { title: a.groupOut, rows: byReturn(rows.filter((r) => kind(r) === "out")) },
    { title: a.upcoming, rows: rows.filter((r) => kind(r) === "booked") },
    { title: a.waitingPayment, rows: rows.filter((r) => r.status === "awaiting_payment") },
    { title: a.recent, rows: (ended ?? []) as Row[] },
  ];

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <TitleRow title={a.title} />
      {searchForm}
      {groups.map((g) =>
        g.rows.length || g.empty ? (
          <section key={g.title} className="flex flex-col gap-2">
            <h2 className="text-xl font-bold">
              {g.title} {g.rows.length > 0 && <span className="text-muted">({g.rows.length})</span>}
            </h2>
            {g.rows.length === 0 ? (
              <p className="text-muted">{g.empty}</p>
            ) : (
              <RowList rows={g.rows} graceHours={graceHours} now={now} />
            )}
          </section>
        ) : null,
      )}
    </div>
  );
}

/**
 * Phones: status and booking number, the customer in the largest words, the gear, the date that matters, then place and
 * money on the last line (the same order as the customer's own list). From 640px the words are three lines on the left,
 * as on Today, and the money is on the right.
 */
function RowList({ rows, graceHours, now }: { rows: Row[]; graceHours: number; now: Date }) {
  const t = getMessages().admin;
  const a = t.bookings;
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
      {rows.map((r) => {
        const kind = statusKind({ status: r.status, pickupAt: r.pickup_at, returnAt: r.return_at }, graceHours, now);
        const out = r.status === "picked_up" || r.status === "returned" || r.status === "closed";
        const owed = OPEN.includes(r.status) ? moneyState(r.rental_fee, r.payments ?? []).rentalOwed : 0;
        const gear = (r.booking_items ?? []).flatMap((i) => one(i.products)?.name ?? []);
        const place = one(r.locations)?.name;
        return (
          <li key={r.code} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-3 py-3 hover:bg-hover sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:px-4">
            <span className="col-span-2 flex flex-wrap items-center gap-x-2 gap-y-1 sm:col-span-1">
              <BookingStatusLabel status={r.status} pickupAt={r.pickup_at} returnAt={r.return_at} graceHours={graceHours} now={now} className="whitespace-nowrap max-sm:px-1.5 max-sm:py-0.5 max-sm:text-xs" />
              {(kind === "overdue" || kind === "missed") && <span className={cn("text-sm font-semibold whitespace-nowrap tabular", TONE_TEXT[STATUS_LOOK[kind].tone])}>{lateBy(new Date(kind === "missed" ? r.pickup_at : r.return_at), now, t.today.late)}</span>}
              <span className="ml-auto flex items-center gap-2 text-sm tracking-wide whitespace-nowrap text-muted sm:hidden">
                {r.code}
                <ChevronRight aria-hidden className="size-4 shrink-0" />
              </span>
            </span>
            <ChevronRight aria-hidden className="size-5 shrink-0 text-muted max-sm:hidden sm:col-start-4 sm:row-span-3 sm:row-start-1" />
            {/* The link covers the whole row. */}
            <Link href={`/admin/bookings/${r.code}`} className="col-span-2 flex min-w-0 flex-wrap items-baseline gap-x-2 outline-offset-[-2px] after:absolute after:inset-0 sm:col-start-1 sm:row-start-2">
              <span className="min-w-0 text-lg leading-6 font-semibold break-words">{one(r.customers)?.full_name}</span>
              <span className="text-sm text-muted">
                <span className="tracking-wide whitespace-nowrap max-sm:hidden">
                  {r.code}
                  {r.is_demo && " · "}
                </span>
                {r.is_demo && "DEMO"}
              </span>
            </Link>
            <span className="col-span-2 line-clamp-2 sm:col-start-1 sm:row-start-3">{gearNames(gear, r.is_demo).join(", ")}</span>
            <span className="col-span-2 text-sm text-muted tabular sm:col-span-1 sm:col-start-2 sm:row-start-1">
              {out ? fill(a.returnOn, { when: formatDayTime(new Date(r.return_at)) }) : fill(a.pickupOn, { when: formatDayTime(new Date(r.pickup_at)) })}
              {place && <span className="max-sm:hidden"> · {place}</span>}
            </span>
            <span className="text-sm text-muted sm:hidden">{place}</span>
            <span className={cn("justify-self-end font-semibold whitespace-nowrap tabular sm:col-start-3 sm:row-span-3 sm:row-start-1", owed > 0 && "text-warning")}>{owed > 0 ? fill(a.toPay, { amount: formatRs(owed) }) : formatRs(r.rental_fee)}</span>
          </li>
        );
      })}
    </ul>
  );
}
