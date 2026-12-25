import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { cancellationLines } from "@/lib/policy-text";
import type { CancellationTier } from "@/lib/booking/rules";
import { featuresFrom } from "@/lib/features-shared";

export const POLICIES_TAG = "policies";
export type PolicyKind = "rental_terms" | "privacy" | "cancellation";
export type Policy = { kind: PolicyKind; version: number; body: string; draft: boolean; publishedAt: string };

/** The newest published version of a policy, with Settings values filled in. */
export async function getPolicy(kind: PolicyKind): Promise<Policy | null> {
  "use cache";
  cacheTag(POLICIES_TAG, "settings");
  cacheLife("hours");
  const db = createAdminClient();
  const [{ data }, { data: settings }] = await Promise.all([
    db.from("policy_versions").select("version, body_md, is_draft, published_at").eq("kind", kind).not("published_at", "is", null).order("version", { ascending: false }).limit(1).maybeSingle(),
    db.from("settings").select("key, value").in("key", ["id_image_retention_days", "cancellation_by_customer", "cancellation_by_us", "features"]),
  ]);
  if (!data) return null;
  const v = Object.fromEntries((settings ?? []).map((r) => [r.key, r.value])) as Record<string, unknown>;
  const w = getMessages().policies.rules;
  const rules = cancellationLines(featuresFrom(v.features).cancellation_fee ? ((v.cancellation_by_customer as CancellationTier[]) ?? []) : null, featuresFrom(v.features).cancellation_fee ? ((v.cancellation_by_us as { refund_percent: number } | undefined)?.refund_percent ?? 100) : 100, w).join("\n");
  return {
    kind,
    version: data.version,
    body: fill(data.body_md, { idDays: String(v.id_image_retention_days ?? 90), rules }),
    draft: data.is_draft,
    publishedAt: data.published_at,
  };
}
