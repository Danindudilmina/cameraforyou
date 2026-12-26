import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { one } from "@/lib/cn";
import { cancellationLines } from "@/lib/policy-text";
import { getBookingSettings } from "@/lib/booking/quote";
import { agreedTerms, fillPolicy, termsValues, type TermsValues } from "@/lib/terms";

export const POLICIES_TAG = "policies";
export type PolicyKind = "rental_terms" | "privacy" | "cancellation";
export type Policy = { kind: PolicyKind; version: number; body: string; draft: boolean; publishedAt: string };

/** What fills the {words} in a policy today, from Settings and the on/off switches. */
export async function policyValues(): Promise<TermsValues & { rules: string }> {
  const s = await getBookingSettings();
  const t = getMessages().policies;
  return { ...termsValues(s, t), rules: cancellationLines(s.cancellationFeeOn ? s.cancellation : null, s.refundByUs, t.rules).join("\n") };
}

/** The rental terms of one booking: the version and wording agreed to when it was made. */
export async function bookingTerms(b: { id: string; priceSnapshot: unknown }): Promise<{ version: number; body: string; draft: boolean }> {
  const [{ data }, now] = await Promise.all([createAdminClient().from("bookings").select("policy_versions (version, body_md, is_draft)").eq("id", b.id).single(), policyValues()]);
  const v = one(data?.policy_versions);
  return { version: v?.version ?? 1, body: agreedTerms(v?.body_md ?? "", b.priceSnapshot, now), draft: v?.is_draft ?? true };
}

/** The newest published version of a policy, with Settings values filled in. */
export async function getPolicy(kind: PolicyKind): Promise<Policy | null> {
  "use cache";
  cacheTag(POLICIES_TAG, "settings");
  cacheLife("hours");
  const db = createAdminClient();
  const [{ data }, values] = await Promise.all([
    db.from("policy_versions").select("version, body_md, is_draft, published_at").eq("kind", kind).not("published_at", "is", null).order("version", { ascending: false }).limit(1).maybeSingle(),
    policyValues(),
  ]);
  if (!data) return null;
  return {
    kind,
    version: data.version,
    body: fillPolicy(data.body_md, values),
    draft: data.is_draft,
    publishedAt: data.published_at,
  };
}
