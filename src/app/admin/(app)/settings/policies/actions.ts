"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { POLICIES_TAG } from "@/lib/policies";
import { brokenPlaceholder } from "@/lib/terms";

export type Result = { ok: true; version?: number } | { ok: false; error: string };
const kind = z.enum(["rental_terms", "privacy", "cancellation"]);

/**
 * Publish new wording as the next version. Old versions are never changed: each booking keeps the
 * terms version the customer agreed to.
 */
export async function publishPolicy(k: string, body: string, lawyerChecked: boolean): Promise<Result> {
  const me = await requireStaff(["owner"]);
  const kk = kind.safeParse(k);
  const text = body.trim();
  if (!kk.success) return { ok: false, error: "Unknown policy." };
  if (text.length < 50) return { ok: false, error: "The wording is too short." };
  if (text.length > 30000) return { ok: false, error: "The wording is too long (30,000 characters at most)." };
  const broken = brokenPlaceholder(text);
  if (broken) return { ok: false, error: `Customers would see "${broken}" as it is. Check the words in {curly brackets}: each one needs both brackets and a name from the note under the box.` };
  const db = createAdminClient();
  const { data: last } = await db.from("policy_versions").select("version, body_md, is_draft").eq("kind", kk.data).order("version", { ascending: false }).limit(1).maybeSingle();
  if (last && last.body_md.trim() === text && last.is_draft === !lawyerChecked) return { ok: false, error: "Nothing has changed." };
  const version = (last?.version ?? 0) + 1;
  const { error } = await db.from("policy_versions").insert({ kind: kk.data, version, body_md: text, is_draft: !lawyerChecked, published_at: new Date().toISOString(), created_by: me.userId });
  if (error) return { ok: false, error: error.message };
  await db.from("audit_log").insert({ actor_id: me.userId, action: "policy.publish", entity: "policy_versions", entity_id: `${kk.data}:${version}`, details: { lawyerChecked } });
  updateTag(POLICIES_TAG);
  return { ok: true, version };
}
