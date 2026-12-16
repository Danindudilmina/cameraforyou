import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { one } from "@/lib/cn";
import { formatDayTime, formatRs } from "@/lib/format";
import { getMessages } from "@/i18n";
import { StatusLabel } from "@/components/ui/StatusLabel";
import type { BookingStatus } from "@/lib/booking/service";

export const instant = false;
export const metadata: Metadata = { title: "Bookings" };

type Row = { code: string; status: BookingStatus; pickup_at: string; rental_fee: number; is_demo: boolean; customers: { full_name: string } | { full_name: string }[] | null };

export default async function AdminBookingsPage() {
  const me = await requireStaff(["owner", "staff"]);
  const t = getMessages();
  const a = t.admin.bookings;
  // Server-checked above; partners and customers never reach this page.
  const { data } = await createAdminClient()
    .from("bookings")
    .select("code, status, pickup_at, rental_fee, is_demo, customers (full_name)")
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
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{a.title}</h1>
      {groups.map((g) =>
        g.rows.length || g.empty ? (
          <section key={g.title} className="flex flex-col gap-2">
            <h2 className="text-xl font-bold">
              {g.title} {g.rows.length > 0 && <span className="text-muted">({g.rows.length})</span>}
            </h2>
            {g.rows.length === 0 ? (
              <p className="text-muted">{g.empty}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {g.rows.map((r) => (
                  <li key={r.code}>
                    <Link href={`/admin/bookings/${r.code}`} className="flex min-h-14 items-center gap-3 rounded-card border border-line bg-surface px-3 py-2 hover:bg-off-white">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="font-semibold">
                          {one(r.customers)?.full_name} <span className="font-normal tracking-wide text-muted">{r.code}</span>
                        </span>
                        <span className="text-sm text-muted tabular">
                          {formatDayTime(new Date(r.pickup_at))} · {formatRs(r.rental_fee)}
                        </span>
                      </span>
                      <span className="flex flex-col items-end gap-1">
                        <StatusLabel tone={r.status === "awaiting_review" || r.status === "payment_review" ? "info" : "neutral"}>{a.action[r.status] ?? t.booking.statusHeading[r.status]}</StatusLabel>
                        {r.is_demo && <StatusLabel tone="neutral">DEMO</StatusLabel>}
                      </span>
                      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null,
      )}
    </div>
  );
}
