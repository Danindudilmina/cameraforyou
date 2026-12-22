import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getPublicSettings } from "@/lib/catalogue/data";
import { MAIN_PLACE } from "@/lib/catalogue/place";

/** Choices for the gear form: categories, brands, locations and other products. */
export async function gearFormOptions(exceptProductId?: string) {
  const supabase = await createClient();
  const { sharedStock } = await getPublicSettings();
  const [cats, brands, locs, prods] = await Promise.all([
    supabase.from("categories").select("id, name").order("sort_order"),
    supabase.from("brands").select("name").order("name"),
    supabase.from("locations").select("id, name, slug, active").order("active", { ascending: false }),
    supabase.from("products").select("id, name").is("archived_at", null).order("name"),
  ]);
  return {
    categories: cats.data ?? [],
    brands: (brands.data ?? []).map((b) => b.name),
    // Shared gear: it is all kept at the main place, so the form has no place to choose.
    locations: (locs.data ?? []).filter((l) => !sharedStock || l.slug === MAIN_PLACE).map((l) => ({ id: l.id, name: l.active ? l.name : `${l.name} (not open yet)` })),
    otherProducts: (prods.data ?? []).filter((p) => p.id !== exceptProductId),
  };
}
