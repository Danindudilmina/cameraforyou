import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { SETTINGS_TAG } from "@/lib/catalogue/data";
import { FEATURE_KEYS, type Features } from "@/lib/features-shared";

export { FEATURE_KEYS, type Features, type FeatureKey } from "@/lib/features-shared";

export const featuresSchema = z.object(Object.fromEntries(FEATURE_KEYS.map((k) => [k, z.boolean()])) as Record<(typeof FEATURE_KEYS)[number], z.ZodBoolean>);

const ALL_OFF = Object.fromEntries(FEATURE_KEYS.map((k) => [k, false])) as Features;

/**
 * Phase 6 switches (Settings → Features on or off). Everything is OFF unless the owner switched it on.
 * A missing or broken row also means OFF.
 */
export async function getFeatures(): Promise<Features> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");
  if (!isSupabaseConfigured() || !process.env.SUPABASE_SECRET_KEY) return ALL_OFF;
  const { data } = await createAdminClient().from("settings").select("value").eq("key", "features").maybeSingle();
  const v = (data?.value ?? {}) as Record<string, unknown>;
  return Object.fromEntries(FEATURE_KEYS.map((k) => [k, v[k] === true])) as Features;
}
