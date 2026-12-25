import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Plus } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { BackBar } from "@/components/admin/BackBar";
import { getFeatures } from "@/lib/features";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDay, formatRs } from "@/lib/format";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { ButtonLink } from "@/components/ui/Button";
import { StatusLabel } from "@/components/ui/StatusLabel";

export const instant = false;
export const metadata: Metadata = { title: "Coupons" };

export default async function AdminCouponsPage({ searchParams }: PageProps<"/admin/coupons">) {
  await requireStaff(["owner"]);
  if (!(await getFeatures()).coupons) notFound();
  const t = getMessages().admin.coupons;
  const saved = Boolean((await searchParams).saved);
  const db = await createClient();
  const [{ data, error }, { data: uses }] = await Promise.all([
    db.from("coupons").select("id, code, kind, value, valid_to, max_uses, min_spend, active").order("created_at", { ascending: false }),
    createAdminClient().from("bookings").select("coupon_id").not("coupon_id", "is", null).not("status", "in", "(expired,rejected,cancelled)"),
  ]);
  if (error) return <StatusLabel tone="danger">{error.message}</StatusLabel>;
  const now = new Date().getTime();
  const used = new Map<string, number>();
  for (const u of uses ?? []) used.set(u.coupon_id!, (used.get(u.coupon_id!) ?? 0) + 1);

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/more" label={getMessages().admin.more.title} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
        <ButtonLink href="/admin/coupons/new" className="sm:w-auto">
          <Plus aria-hidden className="size-5" />
          {t.add}
        </ButtonLink>
      </div>
      <p className="text-muted">{t.intro}</p>
      {saved && (
        <p role="status" className="font-semibold text-success">
          {t.saved}
        </p>
      )}
      {data.length === 0 ? (
        <p className="text-muted">{t.none}</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
          {data.map((c) => {
            const expired = c.valid_to && new Date(c.valid_to).getTime() < now;
            const n = used.get(c.id) ?? 0;
            const usedUp = c.max_uses !== null && n >= c.max_uses;
            const state = !c.active ? t.off : expired ? t.expired : usedUp ? t.usedUp : t.live;
            const tone = c.active && !expired && !usedUp ? "success" : "neutral";
            return (
              <li key={c.id}>
                <Link href={`/admin/coupons/${c.id}`} className="flex min-h-14 items-center gap-3 px-3 py-2 outline-offset-[-2px] hover:bg-hover sm:px-4">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="min-w-0 font-semibold tracking-wide break-all">{c.code}</span>
                      {/* Phones: a small tag beside the code. Wider: the label on the right. */}
                      <span className="flex sm:hidden">
                        <StatusLabel tone={tone} size="tag">
                          {state}
                        </StatusLabel>
                      </span>
                    </span>
                    <span className="text-sm text-muted tabular">
                      {c.kind === "percent" ? fill(t.offPercent, { n: c.value }) : fill(t.offAmount, { amount: formatRs(c.value) })}
                      {c.min_spend > 0 && ` · ${fill(t.minShort, { amount: formatRs(c.min_spend) })}`}
                      {c.valid_to && ` · ${fill(t.untilShort, { date: formatDay(new Date(c.valid_to)) })}`}
                    </span>
                    <span className="text-sm text-muted tabular">{c.max_uses ? fill(t.usesOf, { n, max: c.max_uses }) : fill(t.uses, { n })}</span>
                  </span>
                  <span className="hidden shrink-0 sm:flex">
                    <StatusLabel tone={tone}>{state}</StatusLabel>
                  </span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
