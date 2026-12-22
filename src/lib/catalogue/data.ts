import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient, productImageUrl } from "@/lib/supabase/public";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { rentalPrice, type DiscountTier, type RentalPrice } from "@/lib/pricing";
import { chargedDays } from "@/lib/rental-days";
import type { Availability, CatalogueProduct } from "./search";
import { MAIN_PLACE, PLACE_COOKIE, pickPlace, type Place } from "./place";
import { placeNoticeText, readShared, tooSoonForPlace, type PlaceNotice } from "./place-notice";
import { getMessages } from "@/i18n";
import { DATES_COOKIE, branchRules, pickupAt, returnAt, validDates, type BranchHours, type ChosenDates, type DateRules } from "./dates";

export const CATALOGUE_TAG = "catalogue";

/** The name customers see for a gear type: a shorter label from the language file when there is one. */
function categoryLabel(slug: string, name: string): string {
  return getMessages().home.categoryLabels[slug] ?? name;
}
export const SETTINGS_TAG = "settings";

export type ProductImage = { src: string; srcSet: string; alt: string; width: number; height: number };

export type ProductDetail = CatalogueProduct & {
  categoryName: string;
  description: string | null;
  specs: Record<string, string>;
  inBox: string[];
  deposit: number;
  replacementValue: number | null;
  damageInfo: string | null;
  discountTiers: DiscountTier[] | null;
  worksWith: string[];
  images: ProductImage[];
};

export type Category = { slug: string; name: string };
export type Brand = { slug: string; name: string };

export type Catalogue = {
  categories: Category[];
  brands: Brand[];
  products: ProductDetail[];
};

/** Photos are stored at three widths: name-480.webp, name-960.webp and name.webp (1600px). */
function imageFor(path: string, alt: string, width: number | null, height: number | null): ProductImage {
  const base = path.replace(/\.webp$/, "");
  const w = width ?? 1600;
  const h = height ?? 1200;
  return {
    src: productImageUrl(`${base}-960.webp`),
    srcSet: [`${productImageUrl(`${base}-480.webp`)} 480w`, `${productImageUrl(`${base}-960.webp`)} 960w`, `${productImageUrl(path)} ${w}w`].join(", "),
    alt,
    width: w,
    height: h,
  };
}

/** Published gear, shared by every visitor. Admin changes refresh it straight away (tag "catalogue"). */
export async function getCatalogue(): Promise<Catalogue> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  cacheLife("hours");
  if (!isSupabaseConfigured()) return { categories: [], brands: [], products: [] };

  const db = createPublicClient();
  const [cats, brands, prods] = await Promise.all([
    db.from("categories").select("id, slug, name, sort_order").eq("published", true).order("sort_order"),
    db.from("brands").select("id, slug, name").order("name"),
    db
      .from("products")
      .select(
        "id, slug, name, summary, description, mount, sensor, specs, in_box, shoot_types, search_terms, daily_price, discount_tiers, deposit, replacement_value, damage_info, popular, created_at, is_demo, works_with, category_id, brand_id, product_images (storage_path, alt, width, height, sort_order)",
      )
      .eq("published", true)
      .is("archived_at", null),
  ]);
  if (cats.error || brands.error || prods.error) {
    throw new Error(`Could not load the catalogue: ${(cats.error ?? brands.error ?? prods.error)?.message}`);
  }
  const catById = new Map(cats.data.map((c) => [c.id, c]));
  const brandById = new Map(brands.data.map((b) => [b.id, b]));
  const products: ProductDetail[] = [];
  for (const p of prods.data) {
    const cat = catById.get(p.category_id);
    if (!cat) continue; // category hidden
    const brand = p.brand_id ? brandById.get(p.brand_id) : undefined;
    const imgs = [...(p.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order);
    products.push({
      id: p.id,
      slug: p.slug,
      name: p.name,
      summary: p.summary,
      categorySlug: cat.slug,
      categoryName: categoryLabel(cat.slug, cat.name),
      brandSlug: brand?.slug ?? null,
      brandName: brand?.name ?? null,
      mount: p.mount,
      sensor: p.sensor,
      shootTypes: p.shoot_types ?? [],
      searchTerms: p.search_terms ?? [],
      dailyPrice: p.daily_price,
      popular: p.popular,
      createdAt: p.created_at,
      isDemo: p.is_demo,
      description: p.description,
      specs: Object.fromEntries(Object.entries((p.specs ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v)])),
      inBox: p.in_box ?? [],
      deposit: p.deposit,
      replacementValue: p.replacement_value,
      damageInfo: p.damage_info,
      discountTiers: (p.discount_tiers as DiscountTier[] | null) ?? null,
      worksWith: p.works_with ?? [],
      images: imgs.map((i) => imageFor(i.storage_path, i.alt ?? p.name, i.width, i.height)),
    });
  }
  const usedBrands = new Set(products.map((p) => p.brandSlug));
  return {
    categories: cats.data.map((c) => ({ slug: c.slug, name: categoryLabel(c.slug, c.name) })),
    brands: brands.data.filter((b) => usedBrands.has(b.slug)).map((b) => ({ slug: b.slug, name: b.name })),
    products,
  };
}

export type PublicSettings = {
  /** Shop-wide starting hours (used for a branch without its own hours). */
  rules: DateRules;
  /** Each branch's own date rules, by branch slug. */
  rulesByPlace: Record<string, DateRules>;
  graceHours: number;
  discounts: DiscountTier[];
  /** Every place offers all the gear; each needs this many hours' notice. */
  sharedStock: boolean;
  placeNotice: PlaceNotice;
};

const DEFAULTS: PublicSettings = {
  rules: { opensAt: 540, closesAt: 1140, openDays: [1, 2, 3, 4, 5, 6, 7], closedDates: [], maxDaysAhead: 90 },
  rulesByPlace: {},
  graceHours: 2,
  discounts: [],
  sharedStock: false,
  placeNotice: {},
};

const toMinutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

/** The Settings that public pages need. Saving a setting refreshes this straight away (tag "settings"). */
export async function getPublicSettings(): Promise<PublicSettings> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");
  if (!isSupabaseConfigured() || !process.env.SUPABASE_SECRET_KEY) return DEFAULTS;
  const { data, error } = await createAdminClient()
    .from("settings")
    .select("key, value")
    .in("key", ["opening_hours", "branch_hours", "closed_dates", "max_days_ahead", "late_grace_hours", "long_rental_discounts", "features", "place_notice_hours"]);
  if (error) throw new Error(`Could not load settings: ${error.message}`);
  const v = Object.fromEntries(data.map((r) => [r.key, r.value])) as Record<string, unknown>;
  const hours = v.opening_hours as { open: string; close: string; days: number[] } | undefined;
  const shop = { closedDates: (v.closed_dates as string[] | undefined) ?? [], maxDaysAhead: (v.max_days_ahead as number | undefined) ?? 90 };
  const byBranch = (v.branch_hours as Record<string, BranchHours> | undefined) ?? {};
  return {
    rules: {
      opensAt: hours ? toMinutes(hours.open) : DEFAULTS.rules.opensAt,
      closesAt: hours ? toMinutes(hours.close) : DEFAULTS.rules.closesAt,
      openDays: hours?.days ?? DEFAULTS.rules.openDays,
      ...shop,
    },
    rulesByPlace: Object.fromEntries(Object.entries(byBranch).map(([slug, h]) => [slug, branchRules(h, shop)])),
    graceHours: (v.late_grace_hours as number | undefined) ?? 2,
    discounts: (v.long_rental_discounts as DiscountTier[] | undefined) ?? [],
    ...readShared(v),
  };
}

/** The date rules for one branch (its own hours, or the shop's starting hours). */
export function rulesFor(settings: PublicSettings, slug: string | undefined): DateRules {
  return (slug && settings.rulesByPlace[slug]) || settings.rules;
}

/** The visitor's chosen dates from their cookie, or null. Checked against the chosen branch's hours. Makes the caller dynamic: use inside <Suspense>. */
export const getChosenDates = cache(async (): Promise<ChosenDates | null> => {
  await connection(); // the check uses the current time
  const [jar, settings, place] = await Promise.all([cookies(), getPublicSettings(), getChosenPlace()]);
  return validDates(jar.get(DATES_COOKIE)?.value, rulesFor(settings, place.slug));
});

/** Active pickup places, main place first, then by name. */
export async function getPlaces(): Promise<Place[]> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");
  if (!isSupabaseConfigured()) return [{ slug: MAIN_PLACE, name: "Moratuwa" }];
  const [{ data }, settings] = await Promise.all([createPublicClient().from("locations").select("slug, name, map_url").eq("active", true).order("name"), getPublicSettings()]);
  // A branch with no open days is not open yet: customers don't see it.
  const list: Place[] = (data ?? []).filter((l) => rulesFor(settings, l.slug).openDays.length > 0).map((l) => ({ slug: l.slug, name: l.name, mapUrl: l.map_url }));
  return [...list.filter((p) => p.slug === MAIN_PLACE), ...list.filter((p) => p.slug !== MAIN_PLACE)];
}

/** The visitor's chosen pickup place (cookie, checked against the active places). */
export const getChosenPlace = cache(async (): Promise<Place> => {
  await connection();
  const [jar, places] = await Promise.all([cookies(), getPlaces()]);
  return pickPlace(jar.get(PLACE_COOKIE)?.value, places);
});

/** Products that have at least one rentable unit kept at a place, or anywhere when the gear is shared (null). */
export async function getPlaceProductIds(slug: string | null): Promise<string[]> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  cacheLife("hours");
  if (!isSupabaseConfigured() || !process.env.SUPABASE_SECRET_KEY) return [];
  let q = createAdminClient()
    .from("units")
    .select("product_id, locations!location_id!inner (slug)")
    .eq("active", true)
    .is("archived_at", null)
    .neq("condition", "retired");
  if (slug) q = q.eq("locations.slug", slug);
  const { data } = await q;
  return [...new Set((data ?? []).map((u) => u.product_id as string))];
}

/** Only the products a customer can collect at the chosen place (all of them while there is only one place). */
export async function forChosenPlace<T extends { id: string }>(products: T[]): Promise<T[]> {
  const [places, place, { sharedStock }] = await Promise.all([getPlaces(), getChosenPlace(), getPublicSettings()]);
  if (places.length < 2) return products;
  const here = new Set(await getPlaceProductIds(sharedStock ? null : place.slug));
  return products.filter((p) => here.has(p.id));
}

/** Shared gear: what to tell the customer when the pickup is too soon to bring it to the chosen place, or null. */
export async function getPlaceProblem(dates: ChosenDates): Promise<string | null> {
  const { sharedStock, placeNotice } = await getPublicSettings();
  if (!sharedStock) return null;
  const [place, places] = await Promise.all([getChosenPlace(), getPlaces()]);
  return tooSoonForPlace(placeNotice, place.slug, pickupAt(dates)) ? placeNoticeText(getMessages(), placeNotice, place, places) : null;
}

/** Live availability for the chosen dates at the chosen place (never cached: old availability must not look current). */
export const getAvailability = cache(async (dates: ChosenDates): Promise<Map<string, Availability>> => {
  const place = await getChosenPlace();
  const { data, error } = await createPublicClient().rpc("catalogue_availability", {
    p_start: pickupAt(dates).toISOString(),
    p_end: returnAt(dates).toISOString(),
    p_location: place.slug,
  });
  if (error) throw new Error(`Could not check availability: ${error.message}`);
  return new Map(
    (data as { product_id: string; free_units: number; next_free_start: string | null }[]).map((r) => [
      r.product_id,
      { freeUnits: r.free_units, nextFree: r.next_free_start },
    ]),
  );
});

/** Days on which a product has no free unit, for the product calendar. */
export async function getBusyDays(productId: string, from: string, to: string): Promise<{ day: string; reason: "booked" | "maintenance" }[]> {
  const place = await getChosenPlace();
  const { data, error } = await createPublicClient().rpc("product_busy_days", { p_product: productId, p_from: from, p_to: to, p_location: place.slug });
  if (error) throw new Error(`Could not check the calendar: ${error.message}`);
  return data as { day: string; reason: "booked" | "maintenance" }[];
}

export function priceFor(product: Pick<ProductDetail, "dailyPrice" | "discountTiers">, dates: ChosenDates, settings: PublicSettings): RentalPrice {
  const days = chargedDays(pickupAt(dates), returnAt(dates), settings.graceHours);
  return rentalPrice(product.dailyPrice, days, product.discountTiers ?? settings.discounts);
}
