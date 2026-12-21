import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CircleAlert, CircleCheck, ExternalLink, QrCode } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { productImageUrl } from "@/lib/supabase/public";
import { one } from "@/lib/cn";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { ProductForm } from "@/components/admin/ProductForm";
import { ProductActions } from "@/components/admin/ProductActions";
import { gearFormOptions } from "../options";
import { halvesClass } from "@/components/admin/Halves";

export const instant = false;
export const metadata: Metadata = { title: "Edit gear" };

export default async function EditGearPage({ params, searchParams }: PageProps<"/admin/gear/[id]">) {
  await requireStaff(["owner"]);
  const { id } = await params;
  const { created, saved } = await searchParams;
  const done = created ?? saved;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const t = getMessages().admin.gear;
  const supabase = await createClient();
  const { data: p } = await supabase
    .from("products")
    .select("*, categories (slug), brands (name), product_images (id, storage_path, alt, sort_order), units (id, serial_number, label, location_id, condition, purchase_date, purchase_cost, notes, active, archived_at, is_demo, created_at)")
    .eq("id", id)
    .maybeSingle();
  if (!p) notFound();
  const o = await gearFormOptions(id);
  const images = [...(p.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const units = [...(p.units ?? [])].filter((u) => !u.archived_at).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const status = p.archived_at ? "archived" : p.published ? "published" : "hidden";
  // A fresh form after each save, so it shows what was saved.
  const formKey = `${p.updated_at}-${images.map((i) => `${i.id}${i.alt}`).join()}-${units.map((u) => JSON.stringify(u)).join()}`;
  const specs = Object.entries((p.specs ?? {}) as Record<string, string>).map(([k, v]) => `${k}: ${v}`).join("\n");

  return (
    <div className="flex flex-col gap-5">
      <Link href="/admin/gear" className="-ml-2 flex min-h-11 items-center gap-2 self-start rounded-card px-2 font-medium hover:bg-off-white">
        <ArrowLeft aria-hidden className="size-5" />
        {t.backToList}
      </Link>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">{fill(t.editTitle, { name: p.name })}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <StatusLabel tone={status === "published" ? "success" : "neutral"}>{t.status[status]}</StatusLabel>
          {status === "published" && (
            <a href={`/gear/${one(p.categories)?.slug}/${p.slug}`} className="flex min-h-11 items-center gap-1 font-medium underline underline-offset-4">
              {t.viewOnSite}
              <ExternalLink aria-hidden className="size-4" />
            </a>
          )}
        </div>
      </div>

      {done === "1" && (
        <p role="status" className="flex flex-wrap items-center gap-2 font-medium text-success">
          <CircleCheck aria-hidden className="size-5 shrink-0" />
          {created ? t.newGear.created : t.newGear.saved}
          {created && units.length > 0 && (
            <a
              href={`/admin/labels?units=${units.map((u) => u.id).join(",")}`}
              target="_blank"
              rel="noreferrer"
              className="ml-2 flex min-h-11 items-center gap-2 rounded-card border border-line px-3 font-semibold text-ink hover:bg-off-white"
            >
              <QrCode aria-hidden className="size-5" />
              {t.unitsSection.qrLabels}
            </a>
          )}
        </p>
      )}
      {done === "part" && (
        <p role="alert" className="flex items-start gap-2 font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {t.newGear.createdPart}
        </p>
      )}

      <div className={halvesClass}>
        <ProductForm
          key={formKey}
          locations={o.locations}
          images={images.map((i) => ({ key: i.id, id: i.id, url: productImageUrl(i.storage_path.replace(/\.webp$/, "-480.webp")), alt: i.alt ?? "", originalAlt: i.alt ?? "" }))}
          units={units.map((u) => ({
            key: u.id,
            id: u.id,
            serial: u.serial_number,
            label: u.label ?? "",
            locationId: u.location_id,
            condition: u.condition,
            purchaseDate: u.purchase_date ?? "",
            purchaseCost: u.purchase_cost == null ? "" : String(u.purchase_cost),
            notes: u.notes ?? "",
            active: u.active,
            isDemo: u.is_demo,
          }))}
          categories={o.categories}
          brands={o.brands}
          otherProducts={o.otherProducts}
          isDemo={p.is_demo}
          value={{
            id: p.id,
            name: p.name,
            categoryId: p.category_id,
            brandName: one(p.brands)?.name ?? "",
            summary: p.summary ?? "",
            description: p.description ?? "",
            mount: p.mount ?? "",
            sensor: p.sensor ?? "",
            dailyPrice: String(p.daily_price),
            deposit: String(p.deposit),
            replacementValue: p.replacement_value == null ? "" : String(p.replacement_value),
            discountTiers: p.discount_tiers ?? null,
            inBox: (p.in_box ?? []).join("\n"),
            specs,
            shootTypes: p.shoot_types ?? [],
            searchTerms: (p.search_terms ?? []).join(", "),
            damageInfo: p.damage_info ?? "",
            worksWith: p.works_with ?? [],
            popular: p.popular,
            published: p.published,
          }}
        />
        <div className="flex flex-col gap-4">
          <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
            <ProductActions productId={p.id} archived={Boolean(p.archived_at)} />
          </section>
        </div>
      </div>
    </div>
  );
}
