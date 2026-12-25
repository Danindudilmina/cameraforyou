import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Plus } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { BackBar } from "@/components/admin/BackBar";
import { getFeatures } from "@/lib/features";
import { createClient } from "@/lib/supabase/server";
import { depositText, formatRs } from "@/lib/format";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { ButtonLink } from "@/components/ui/Button";
import { StatusLabel } from "@/components/ui/StatusLabel";

export const instant = false;
export const metadata: Metadata = { title: "Kits" };

export default async function AdminKitsPage({ searchParams }: PageProps<"/admin/kits">) {
  await requireStaff(["owner"]);
  const features = await getFeatures();
  if (!features.kits) notFound();
  const t = getMessages().admin.kits;
  const saved = typeof (await searchParams).saved === "string";
  const db = await createClient();
  const { data, error } = await db.from("kits").select("id, name, daily_price, deposit, published, archived_at, is_demo, kit_items (quantity)").order("archived_at", { nullsFirst: true }).order("name");
  if (error) return <StatusLabel tone="danger">{error.message}</StatusLabel>;
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/more" label={getMessages().admin.more.title} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
        <ButtonLink href="/admin/kits/new" className="sm:w-auto">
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
          {data.map((k) => {
            const state = k.archived_at ? t.archived : k.published ? t.onSite : t.hidden;
            const tone = !k.archived_at && k.published ? "success" : "neutral";
            return (
            <li key={k.id}>
              <Link href={`/admin/kits/${k.id}`} className="flex min-h-14 items-center gap-3 px-3 py-2 outline-offset-[-2px] hover:bg-hover sm:px-4">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="min-w-0 font-semibold break-words">{k.name}</span>
                    {/* Phones: a small tag beside the name. Wider: the label on the right. */}
                    <span className="flex sm:hidden">
                      <StatusLabel tone={tone} size="tag">
                        {state}
                      </StatusLabel>
                    </span>
                    {k.is_demo && <span className="rounded bg-off-white px-1.5 text-xs font-semibold text-muted">DEMO</span>}
                  </span>
                  <span className="text-sm text-muted tabular">
                    {fill(t.line, { n: (k.kit_items ?? []).reduce((n, i) => n + i.quantity, 0), price: formatRs(k.daily_price), deposit: features.deposits ? depositText(k.deposit) : "" })}
                  </span>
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
