import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { one } from "@/lib/cn";
import { formatDayTime, formatRs } from "@/lib/format";
import { getMessages } from "@/i18n";
import { BookingStatusLabel } from "@/components/admin/BookingStatusLabel";
import { getBookingSettings } from "@/lib/booking/quote";
import { inputClass } from "@/components/ui/styles";
import { AutoSubmitSelect } from "@/components/admin/AutoSubmit";
import type { BookingStatus } from "@/lib/booking/service";

export const instant = false;
export const metadata: Metadata = { title: "Bookings" };

type Row = { code: string; status: BookingStatus; pickup_at: string; return_at: string; rental_fee: number; is_demo: boolean; customers: { full_name: string } | { full_name: string }[] | null };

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
  let query = db.from("bookings").select("code, status, pickup_at, return_at, rental_fee, is_demo, customers (full_name)").neq("status", "held");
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
  // One row: search box, Search button, then status on the right (applies at once) (owner, 22 Dec 2026).
  const searchForm = (
    <form className="flex flex-col gap-3" role="search">
      <div className="flex gap-2">
        <label htmlFor="admin-bookings-q" className="sr-only">
          {x.search}
        </label>
        <div className="relative flex min-w-0 flex-1 gap-2">
          <input id="admin-bookings-q" name="q" type="search" defaultValue={q} placeholder={x.searchHint} className={`${inputClass} min-w-0 flex-1 max-sm:pr-11 max-sm:[&::-webkit-search-cancel-button]:hidden`} enterKeyHint="search" />
          {/* Phones: an icon inside the box, which leaves room to read what you type. */}
          <button
            type="submit"
            className="flex min-h-12 shrink-0 items-center justify-center rounded-card border border-muted/70 bg-surface px-5 font-semibold hover:border-ink max-sm:absolute max-sm:inset-y-0 max-sm:right-0 max-sm:w-11 max-sm:border-transparent max-sm:bg-transparent max-sm:px-0"
          >
            <Search aria-hidden className="size-5 sm:hidden" />
            <span className="max-sm:sr-only">{x.searchGo}</span>
          </button>
        </div>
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
  const { data } = await createAdminClient()
    .from("bookings")
    .select("code, status, pickup_at, return_at, rental_fee, is_demo, customers (full_name)")
    .neq("status", "held")
    .gte("pickup_at", new Date(new Date().setDate(new Date().getDate() - 30)).toISOString())
    .order("pickup_at", { ascending: true })
    .limit(300);
  const rows = (data ?? []) as Row[];
  const groups: { title: string; rows: Row[]; empty?: string }[] = [
    { title: a.needsYou, rows: rows.filter((r) => (r.status === "awaiting_review" && me.role === "owner") || r.status === "payment_review"), empty: a.nothingNeeded },
    { title: a.waitingPayment, rows: rows.filter((r) => r.status === "awaiting_payment") },
    { title: a.upcoming, rows: rows.filter((r) => r.status === "confirmed" || r.status === "picked_up") },
    { title: a.recent, rows: rows.filter((r) => ["expired", "rejected", "cancelled", "no_show", "closed", "returned"].includes(r.status) ).reverse().slice(0, 20) },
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

function RowList({ rows, graceHours, now }: { rows: Row[]; graceHours: number; now: Date }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
      {rows.map((r) => (
        <li key={r.code}>
          <Link href={`/admin/bookings/${r.code}`} className="flex min-h-14 items-center gap-3 px-3 py-2.5 outline-offset-[-2px] hover:bg-hover sm:py-2">
            {/* Same as Today. Phones: name, then code with the status as a small tag, then date and price. Wider: one line of details and the status on the right. */}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-semibold break-words">{one(r.customers)?.full_name}</span>
              <span className="flex flex-col gap-x-2 gap-y-0.5 text-sm text-muted tabular sm:flex-row sm:flex-wrap sm:items-center">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:contents">
                  <span className="tracking-wide whitespace-nowrap">{r.code}</span>
                  <span className="flex sm:hidden">
                    <BookingStatusLabel status={r.status} returnAt={r.return_at} graceHours={graceHours} now={now} size="tag" className="whitespace-nowrap" />
                  </span>
                  {r.is_demo && <span className="rounded bg-off-white px-1.5 text-xs font-semibold sm:order-1">DEMO</span>}
                </span>
                <span className="flex flex-wrap items-center gap-x-2">
                  <span className="whitespace-nowrap">{formatDayTime(new Date(r.pickup_at))}</span>
                  <span className="font-semibold whitespace-nowrap text-ink">{formatRs(r.rental_fee)}</span>
                </span>
              </span>
            </span>
            <span className="hidden shrink-0 sm:flex">
              <BookingStatusLabel status={r.status} returnAt={r.return_at} graceHours={graceHours} now={now} className="whitespace-nowrap" />
            </span>
            <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
