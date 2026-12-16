import type { Metadata } from "next";
import { GearImport } from "@/components/admin/GearImport";
import Link from "next/link";
import { Download, Plus } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { one } from "@/lib/cn";
import { productImageUrl } from "@/lib/supabase/public";
import { formatRs } from "@/lib/format";
import { getMessages } from "@/i18n";
import { plural } from "@/i18n/fill";
import { ButtonLink } from "@/components/ui/Button";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { inputClass } from "@/components/ui/styles";
import { matchScore } from "@/lib/catalogue/search";

export const instant = false;
export const metadata: Metadata = { title: "Gear" };

export default async function AdminGearPage({ searchParams }: PageProps<"/admin/gear">) {
  await requireStaff(["owner"]);
  const t = getMessages().admin.gear;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const showArchived = sp.archived === "1";
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("id, name, summary, daily_price, published, archived_at, is_demo, mount, sensor, search_terms, categories (name, slug), brands (name), units (id, active, archived_at), product_images (storage_path, sort_order)")
    .order("created_at", { ascending: false });
  if (error) return <StatusLabel tone="danger">{error.message}</StatusLabel>;

  const rows = data
    .filter((p) => showArchived || !p.archived_at)
    .filter(
      (p) =>
        !q ||
        matchScore(
          {
            id: p.id, slug: p.id, name: p.name, summary: p.summary, categorySlug: "", brandSlug: null, brandName: one(p.brands)?.name ?? null,
            mount: p.mount, sensor: p.sensor, shootTypes: [], searchTerms: p.search_terms ?? [], dailyPrice: p.daily_price, popular: false, createdAt: "", isDemo: false,
          },
          q,
        ) > 0,
    );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold">{t.title}</h1>
          <p className="text-muted">{t.intro}</p>
        </div>
        <ButtonLink href="/admin/gear/new" size="lg" className="sm:w-auto">
          <Plus aria-hidden className="size-5" />
          {t.add}
        </ButtonLink>
      </div>

      <form className="flex flex-wrap items-center gap-3" role="search">
        <label htmlFor="admin-gear-q" className="sr-only">
          {t.search}
        </label>
        <input id="admin-gear-q" name="q" type="search" defaultValue={q} placeholder={t.search} className={`${inputClass} min-w-0 flex-1 basis-56`} />
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" name="archived" value="1" defaultChecked={showArchived} className="size-5 accent-magenta" />
          {t.showArchived}
        </label>
        <button type="submit" className="min-h-11 rounded-card border border-ink px-4 font-semibold">
          {t.search.split(" ")[0]}
        </button>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-5">{t.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((p) => {
            const img = [...(p.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0];
            const units = (p.units ?? []).filter((u) => !u.archived_at);
            const status = p.archived_at ? "archived" : p.published ? "published" : "hidden";
            return (
              <li key={p.id}>
                <Link href={`/admin/gear/${p.id}`} className="flex items-center gap-3 rounded-card border border-line bg-surface p-3 outline-2 outline-transparent hover:outline-magenta">
                  <span className="flex aspect-[4/3] w-20 shrink-0 items-center justify-center overflow-hidden rounded bg-off-white text-center text-[10px] text-muted">
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={productImageUrl(img.storage_path.replace(/\.webp$/, "-480.webp"))} alt="" className="h-full w-full object-contain" loading="lazy" />
                    ) : (
                      <span aria-hidden>{p.name}</span>
                    )}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-semibold">{p.name}</span>
                    <span className="text-sm text-muted">
                      {one(p.categories)?.name} · <span className="tabular">{formatRs(p.daily_price)}</span> {getMessages().common.perDay}
                    </span>
                    <span className="flex flex-wrap gap-1.5">
                      <StatusLabel tone={status === "published" ? "success" : "neutral"}>{t.status[status]}</StatusLabel>
                      {units.length === 0 ? (
                        <StatusLabel tone="danger">{t.noUnits}</StatusLabel>
                      ) : (
                        <StatusLabel tone="neutral">{plural(t.units, units.length)}</StatusLabel>
                      )}
                      {p.is_demo && <StatusLabel tone="info">DEMO</StatusLabel>}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {/* A file download, not a page: a plain link is right here. */}
      <div className="flex flex-wrap gap-x-6">
        <a href="/admin/gear/export" download className="flex min-h-11 items-center gap-2 self-start font-medium underline underline-offset-4">
        <Download aria-hidden className="size-5" />
        {t.exportCsv}
      </a>
        <GearImport />
      </div>
    </div>
  );
}
