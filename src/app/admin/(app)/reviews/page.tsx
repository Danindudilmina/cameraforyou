import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { BackBar } from "@/components/admin/BackBar";
import { getFeatures } from "@/lib/features";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDay } from "@/lib/format";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { one } from "@/lib/cn";
import { Stars } from "@/components/site/Stars";
import { ReviewDecision } from "@/components/admin/ReviewDecision";

export const instant = false;
export const metadata: Metadata = { title: "Reviews" };

type Row = {
  id: string;
  rating: number;
  body: string | null;
  status: "pending" | "approved" | "rejected";
  display_name: string | null;
  gear: string | null;
  created_at: string;
  bookings: { code: string; is_demo: boolean; customers: { full_name: string } | null } | null;
};

/** Owner reads every review: nothing appears on the site until it is published here. */
export default async function AdminReviewsPage() {
  await requireStaff(["owner"]);
  if (!(await getFeatures()).reviews) notFound();
  const t = getMessages().admin.reviews;
  const rt = getMessages().reviews;
  const { data } = await createAdminClient()
    .from("reviews")
    .select("id, rating, body, status, display_name, gear, created_at, bookings (code, is_demo, customers (full_name))")
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = (data ?? []) as unknown as Row[];
  const groups = [
    { title: t.waiting, rows: rows.filter((r) => r.status === "pending"), empty: t.noneWaiting },
    { title: t.published, rows: rows.filter((r) => r.status === "approved"), empty: t.nonePublished },
    { title: t.notPublished, rows: rows.filter((r) => r.status === "rejected"), empty: null },
  ];

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/more" label={getMessages().admin.more.title} />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
        <p className="max-w-[60ch] text-muted">{t.intro}</p>
      </div>
      {groups.map((g) =>
        g.rows.length === 0 && !g.empty ? null : (
          <section key={g.title} className="flex flex-col gap-2">
            <h2 className="text-xl font-bold">
              {g.title} {g.rows.length > 0 && <span className="text-muted">({g.rows.length})</span>}
            </h2>
            {g.rows.length === 0 ? (
              <p className="text-muted">{g.empty}</p>
            ) : (
              <ul className="flex flex-col gap-2 md:grid md:grid-cols-2 md:gap-4">
                {g.rows.map((r) => {
                  const b = one(r.bookings);
                  return (
                    <li key={r.id} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Stars rating={r.rating} label={fill(rt.outOf, { n: r.rating })} />
                        <span className="text-sm text-muted">{formatDay(new Date(r.created_at))}</span>
                      </div>
                      {r.body ? <p className="break-words whitespace-pre-line">{r.body}</p> : <p className="text-muted italic">{t.noText}</p>}
                      <p className="text-sm text-muted">
                        {fill(t.shownAs, { name: r.display_name ?? "", gear: r.gear ?? "" })}
                        {b && (
                          <>
                            {" · "}
                            <Link href={`/admin/bookings/${b.code}`} className="font-semibold text-ink underline underline-offset-4">
                              {b.code}
                            </Link>{" "}
                            {one(b.customers)?.full_name}
                            {b.is_demo && <span className="ml-2 rounded bg-off-white px-1.5 text-xs font-semibold">DEMO</span>}
                          </>
                        )}
                      </p>
                      <ReviewDecision id={r.id} status={r.status} />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ),
      )}
    </div>
  );
}
