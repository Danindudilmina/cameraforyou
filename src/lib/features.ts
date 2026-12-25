import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { SETTINGS_TAG } from "@/lib/catalogue/data";
import { FEATURE_KEYS, featuresFrom, type Features } from "@/lib/features-shared";

export { FEATURE_KEYS, type Features, type FeatureKey } from "@/lib/features-shared";

export const featuresSchema = z.object(Object.fromEntries(FEATURE_KEYS.map((k) => [k, z.boolean()])) as Record<(typeof FEATURE_KEYS)[number], z.ZodBoolean>);

/**
 * Phase 6 switches (Settings → Features on or off). Off unless the owner switched it on, except the
 * late and cancellation fees, which are on unless switched off (`featuresFrom`).
 */
export async function getFeatures(): Promise<Features> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");
  if (!isSupabaseConfigured() || !process.env.SUPABASE_SECRET_KEY) return featuresFrom(null);
  const { data } = await createAdminClient().from("settings").select("value").eq("key", "features").maybeSingle();
  return featuresFrom(data?.value);
}
