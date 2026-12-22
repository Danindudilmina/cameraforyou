import type { Metadata } from "next";
import { GearImport } from "@/components/admin/GearImport";
import Link from "next/link";
import { ChevronRight, Download, Plus } from "lucide-react";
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
import { CoverChooser, type CoverChoice } from "@/components/admin/CoverChooser";
import { COVER_KEY, readCover } from "@/lib/catalogue/covers";
import { AutoSubmitSelect } from "@/components/admin/AutoSubmit";

export const instant = false;
export const metadata: Metadata = { title: "Gear" };

export default async function AdminGearPage({ searchParams }: PageProps<"/admin/gear">) {
  await requireStaff(["owner"]);
  const t = getMessages().admin.gear;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const pick = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).slice(0, 40) : "");
  const cat = pick("cat");
  const place = pick("place");
  const status = pick("status");
  const supabase = await createClient();
  const [{ data, error }, { data: locs }, { data: coverRows }] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, summary, daily_price, published, archived_at, is_demo, mount, sensor, search_terms, categories (name, slug), brands (name), units (id, active, archived_at, location_id), product_images (storage_path, sort_order)")
      .order("created_at", { ascending: false }),
    supabase.from("locations").select("id, name").eq("active", true).order("name"),
    supabase.from("settings").select("key, value").like("key", `${COVER_KEY}%`),
  ]);
  if (error) return <StatusLabel tone="danger">{error.message}</StatusLabel>;

  // Only gear without any photo: a photo that is there is never offered a replacement.
  const covers = new Map((coverRows ?? []).map((r) => [r.key.slice(COVER_KEY.length), readCover(r.value)]));
  const noPhoto = data.filter((p) => !p.archived_at && !p.product_images?.length);
  const toChoose: CoverChoice[] = noPhoto
    .filter((p) => covers.get(p.id)?.status === "choose" && covers.get(p.id)!.options.length)
    .map((p) => ({ id: p.id, name: p.name, options: covers.get(p.id)!.options.map((o) => ({ ...o, src: productImageUrl(o.path.replace(/\.webp$/, "-960.webp")) })) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const ownPhoto = new Set(noPhoto.filter((p) => covers.get(p.id) && !toChoose.some((c) => c.id === p.id)).map((p) => p.id));

  const liveUnits = (p: (typeof data)[number]) => (p.units ?? []).filter((u) => !u.archived_at);
  const cats = [...new Map(data.map((p) => one(p.categories)).filter((c): c is { name: string; slug: string } => Boolean(c)).map((c) => [c.slug, c.name])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const filtering = Boolean(q || cat || place || status);
  const rows = data
    .filter((p) => (status === "archived" ? Boolean(p.archived_at) : !p.archived_at))
    .filter((p) => !status || status === "archived" || (status === "published" ? p.published : status === "hidden" ? !p.published : status === "noUnits" ? liveUnits(p).length === 0 : status === "demo" ? p.is_demo : true))
    .filter((p) => !cat || one(p.categories)?.slug === cat)
    .filter((p) => !place || liveUnits(p).some((u) => u.location_id === place))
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
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
          <ButtonLink href="/admin/gear/new" className="shrink-0">
            <Plus aria-hidden className="size-5" />
            {t.add}
          </ButtonLink>
        </div>
        <p className="text-sm text-muted md:text-base">{t.intro}</p>
      </div>

      <CoverChooser items={toChoose} />

      <form className="flex flex-col gap-2" role="search">
        <div className="flex gap-2">
          <label htmlFor="admin-gear-q" className="sr-only">
            {t.search}
          </label>
          <input id="admin-gear-q" name="q" type="search" defaultValue={q} placeholder={t.search} className={`${inputClass} min-w-0 flex-1`} />
          <button type="submit" className="min-h-12 shrink-0 rounded-card border border-muted/70 bg-surface px-5 font-semibold hover:border-ink">
            {t.filter.go}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <label className="min-w-0">
            <span className="sr-only">{t.filter.category}</span>
            <AutoSubmitSelect name="cat" defaultValue={cat} className={inputClass}>
              <option value="">{t.filter.all}</option>
              {cats.map(([slug, name]) => (
                <option key={slug} value={slug}>
                  {name}
                </option>
              ))}
            </AutoSubmitSelect>
          </label>
          <label className="min-w-0">
            <span className="sr-only">{t.filter.place}</span>
            <AutoSubmitSelect name="place" defaultValue={place} className={inputClass}>
              <option value="">{t.filter.allPlaces}</option>
              {(locs ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </AutoSubmitSelect>
          </label>
          <label className="col-span-2 min-w-0 sm:col-span-1">
            <span className="sr-only">{t.filter.status}</span>
            <AutoSubmitSelect name="status" defaultValue={status} className={inputClass}>
              <option value="">{t.filter.allStatus}</option>
              <option value="published">{t.status.published}</option>
              <option value="hidden">{t.status.hidden}</option>
              <option value="noUnits">{t.filter.noUnits}</option>
              <option value="demo">DEMO</option>
              <option value="archived">{t.status.archived}</option>
            </AutoSubmitSelect>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-x-4">
          <p className="text-sm text-muted" role="status">
            {plural(t.filter.count, rows.length)}
          </p>
          {filtering && (
            <Link href="/admin/gear" className="flex min-h-11 items-center font-medium underline underline-offset-4">
              {t.filter.clear}
            </Link>
          )}
        </div>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-5">{filtering ? t.filter.none : t.empty}</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
          {rows.map((p) => {
            const img = [...(p.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0];
            const units = liveUnits(p);
            const status = p.archived_at ? "archived" : p.published ? "published" : "hidden";
            return (
              <li key={p.id}>
                <Link href={`/admin/gear/${p.id}`} className="flex items-center gap-3 p-3 outline-offset-[-2px] hover:bg-hover">
                  <span className="flex aspect-[4/3] w-20 shrink-0 items-center justify-center overflow-hidden rounded bg-off-white text-center text-[10px] text-muted">
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={productImageUrl(img.storage_path.replace(/\.webp$/, "-480.webp"))} alt="" className="h-full w-full object-contain" loading="lazy" />
                    ) : (
                      <span aria-hidden>{p.name}</span>
                    )}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-semibold break-words">{p.name}</span>
                    {/* Phones: details, then the status as a small tag. Wider: one line of details and the status on the right, like the other lists. */}
                    <span className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2">
                      <span className="text-sm text-muted">
                        {one(p.categories)?.name} · <span className="tabular">{formatRs(p.daily_price)}</span> {getMessages().common.perDay}
                      </span>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="flex sm:hidden">
                          <StatusLabel size="tag" tone={status === "published" ? "success" : "neutral"}>{t.status[status]}</StatusLabel>
                        </span>
                        {units.length === 0 ? (
                          <StatusLabel size="tag" tone="danger">{t.noUnits}</StatusLabel>
                        ) : (
                          <span className="rounded bg-off-white px-1.5 text-xs font-semibold tabular">{plural(t.units, units.length)}</span>
                        )}
                        {ownPhoto.has(p.id) && <span className="rounded bg-off-white px-1.5 text-xs font-semibold">{t.ownPhoto}</span>}
                        {p.is_demo && <span className="rounded bg-off-white px-1.5 text-xs font-semibold text-muted">DEMO</span>}
                      </span>
                    </span>
                  </span>
                  <span className="hidden shrink-0 sm:flex">
                    <StatusLabel tone={status === "published" ? "success" : "neutral"}>{t.status[status]}</StatusLabel>
                  </span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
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
