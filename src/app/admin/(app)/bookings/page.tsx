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
import { getBookingSettings } from "@/lib/booking/quote";
import { inputClass } from "@/components/ui/styles";
import { AutoSubmitSelect } from "@/components/admin/AutoSubmit";
import { SearchField } from "@/components/ui/SearchField";
import { moneyState, type LedgerLine } from "@/lib/booking/counter";
import { statusKind } from "@/lib/booking/status-look";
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

const SELECT = "code, status, pickup_at, return_at, rental_fee, is_demo, customers (full_name), locations (name), booking_items (products (name)), payments (kind, method, amount, status)";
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
        <h1 className="text-2xl font-bold md:text-3xl">{a.title}</h1>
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
  const kind = (r: Row) => statusKind(r.status, r.return_at, graceHours, now);
  const byReturn = (l: Row[]) => [...l].sort((p, q) => p.return_at.localeCompare(q.return_at));
  // The most urgent first; each group is one step of a booking.
  const groups: { title: string; rows: Row[]; empty?: string }[] = [
    { title: a.requests, rows: rows.filter((r) => (r.status === "awaiting_review" && me.role === "owner") || r.status === "payment_review"), empty: a.noRequests },
    { title: a.groupOverdue, rows: byReturn(rows.filter((r) => kind(r) === "overdue")) },
    { title: a.groupBack, rows: byReturn(rows.filter((r) => r.status === "returned")) },
    { title: a.groupOut, rows: byReturn(rows.filter((r) => kind(r) === "out")) },
    { title: a.upcoming, rows: rows.filter((r) => r.status === "confirmed") },
    { title: a.waitingPayment, rows: rows.filter((r) => r.status === "awaiting_payment") },
    { title: a.recent, rows: (ended ?? []) as Row[] },
  ];

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <h1 className="text-2xl font-bold md:text-3xl">{a.title}</h1>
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

/** Customer, gear, date, branch, rental, status: the same columns in every group on a computer. */
const COLUMNS = "md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.5fr)_12.5rem_7.5rem_8rem_9.5rem_1.25rem] md:items-center md:gap-x-3";

function RowList({ rows, graceHours, now }: { rows: Row[]; graceHours: number; now: Date }) {
  const a = getMessages().admin.bookings;
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface">
      <div aria-hidden className={cn("hidden border-b border-line bg-off-white px-3 py-1.5 text-sm font-semibold text-muted", COLUMNS)}>
        <span>{a.columns.who}</span>
        <span>{a.columns.gear}</span>
        <span>{a.columns.when}</span>
        <span>{a.columns.place}</span>
        <span className="text-right">{a.columns.money}</span>
        <span>{a.columns.status}</span>
      </div>
      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const out = r.status === "picked_up" || r.status === "returned" || r.status === "closed";
          const when = out ? fill(a.returnOn, { when: formatDayTime(new Date(r.return_at)) }) : fill(a.pickupOn, { when: formatDayTime(new Date(r.pickup_at)) });
          const place = one(r.locations)?.name;
          const gear = (r.booking_items ?? []).map((i) => one(i.products)?.name).filter(Boolean).join(", ");
          const owed = OPEN.includes(r.status) ? moneyState(r.rental_fee, r.payments ?? []).rentalOwed : 0;
          const money = owed > 0 ? <span className="font-semibold whitespace-nowrap text-warning">{fill(a.toPay, { amount: formatRs(owed) })}</span> : <span className="font-semibold whitespace-nowrap text-ink">{formatRs(r.rental_fee)}</span>;
          const status = (size: "tag" | "label") => <BookingStatusLabel status={r.status} returnAt={r.return_at} graceHours={graceHours} now={now} size={size} className="whitespace-nowrap" />;
          return (
            <li key={r.code}>
              {/* Phones: name, then code with the status as a small tag, then the date that matters, branch and money. Computers: columns. */}
              <Link href={`/admin/bookings/${r.code}`} className={cn("flex min-h-14 items-center gap-3 px-3 py-2.5 outline-offset-[-2px] hover:bg-hover md:py-2", COLUMNS)}>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-semibold break-words">{one(r.customers)?.full_name}</span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                    <span className="tracking-wide whitespace-nowrap">{r.code}</span>
                    <span className="flex md:hidden">{status("tag")}</span>
                    {r.is_demo && <span className="rounded bg-off-white px-1.5 text-xs font-semibold">DEMO</span>}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 text-sm text-muted tabular md:hidden">
                    <span>{when}</span>
                    <span>{place}</span>
                    {money}
                  </span>
                </span>
                <span className="hidden text-sm text-muted md:line-clamp-2">{gear}</span>
                <span className="hidden text-sm tabular md:block">{when}</span>
                <span className="hidden text-sm md:block">{place}</span>
                <span className="hidden text-right text-sm tabular md:block">{money}</span>
                <span className="hidden md:flex">{status("label")}</span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
