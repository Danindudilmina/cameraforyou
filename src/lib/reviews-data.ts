import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { SETTINGS_TAG } from "@/lib/catalogue/data";

export type PublicReview = { id: string; rating: number; body: string | null; name: string; gear: string | null; month: string };

/** Latest reviews the owner published. Only what is shown: no customer details. */
export async function getPublishedReviews(limit = 6): Promise<PublicReview[]> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");
  if (!isSupabaseConfigured() || !process.env.SUPABASE_SECRET_KEY) return [];
  const { data } = await createAdminClient()
    .from("reviews")
    .select("id, rating, body, display_name, gear, created_at")
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(limit);
  const month = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "Asia/Colombo" });
  return (data ?? []).map((r) => ({ id: r.id, rating: r.rating, body: r.body, name: r.display_name ?? "Customer", gear: r.gear, month: month.format(new Date(r.created_at)) }));
}
