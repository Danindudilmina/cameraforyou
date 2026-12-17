import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { CATALOGUE_TAG, getCatalogue, type ProductDetail } from "./data";
import { kitFreeCount } from "@/lib/kits";
import type { Availability } from "./search";
import type { DiscountTier } from "@/lib/pricing";

export type Kit = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  dailyPrice: number;
  deposit: number;
  /** Own long-rental discount; null = the shop-wide one in Settings, [] = none. */
  discountTiers: DiscountTier[] | null;
  isDemo: boolean;
  items: { product: ProductDetail; qty: number }[];
};

/**
 * Published kits whose every item is published gear. A kit with a hidden or archived item is left
 * out, so it can never be booked short of an item.
 */
export async function getKits(): Promise<Kit[]> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  cacheLife("hours");
  if (!isSupabaseConfigured()) return [];
  const [catalogue, { data, error }] = await Promise.all([
    getCatalogue(),
    createPublicClient()
      .from("kits")
      .select("id, slug, name, description, daily_price, deposit, discount_tiers, is_demo, kit_items (product_id, quantity)")
      .eq("published", true)
      .is("archived_at", null)
      .order("name"),
  ]);
  if (error) throw new Error(`Could not load kits: ${error.message}`);
  const byId = new Map(catalogue.products.map((p) => [p.id, p]));
  const kits: Kit[] = [];
  for (const k of data ?? []) {
    const items = (k.kit_items ?? []).map((i) => ({ product: byId.get(i.product_id), qty: i.quantity }));
    if (!items.length || items.some((i) => !i.product)) continue;
    kits.push({
      id: k.id,
      slug: k.slug,
      name: k.name,
      description: k.description,
      dailyPrice: k.daily_price,
      deposit: k.deposit,
      discountTiers: (k.discount_tiers as DiscountTier[] | null) ?? null,
      isDemo: k.is_demo,
      items: items as Kit["items"],
    });
  }
  return kits;
}

/** How many of a kit are free for the chosen dates and place (every item must be free). */
export function kitFree(kit: Kit, availability: Map<string, Availability>): number {
  return kitFreeCount(
    kit.items.map((i) => ({ productId: i.product.id, qty: i.qty })),
    (id) => availability.get(id)?.freeUnits ?? 0,
  );
}

/** Value of the items if rented one by one, per day (to show what the kit saves). */
export const kitItemsDaily = (kit: Kit) => kit.items.reduce((n, i) => n + i.product.dailyPrice * i.qty, 0);
