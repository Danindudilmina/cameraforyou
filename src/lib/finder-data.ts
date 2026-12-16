import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { SETTINGS_TAG } from "@/lib/catalogue/data";
import { DEFAULT_FINDER_RULES, readFinderRules, type FinderRules } from "@/lib/finder";

/** The owner's gear finder rules (Admin → Gear finder). */
export async function getFinderRules(): Promise<FinderRules> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");
  if (!isSupabaseConfigured() || !process.env.SUPABASE_SECRET_KEY) return DEFAULT_FINDER_RULES;
  const { data } = await createAdminClient().from("settings").select("value").eq("key", "finder_rules").maybeSingle();
  return readFinderRules(data?.value);
}
