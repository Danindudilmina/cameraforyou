"use server";

import { revalidatePath, updateTag } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { SETTINGS_TAG } from "@/lib/catalogue/data";
import { finderRulesSchema, type FinderRules } from "@/lib/finder";
import { getMessages } from "@/i18n";

export type FinderSaveResult = { ok: true } | { ok: false; error: string };

/** Owner only. Saves the gear finder rules (shoot types on/off, tips, gear shown first, budget steps). */
export async function saveFinderRules(raw: FinderRules): Promise<FinderSaveResult> {
  const me = await requireStaff(["owner"]);
  const t = getMessages().admin.finder;
  const parsed = finderRulesSchema.safeParse(raw);
  if (!parsed.success) {
    const path = parsed.error.issues[0].path;
    return { ok: false, error: path[0] === "budgets" ? t.errors.budget : t.errors.generic };
  }
  const rules = { ...parsed.data, budgets: [...new Set(parsed.data.budgets)].sort((a, b) => a - b) };
  const db = createAdminClient();
  // Gear shown first must be real gear.
  const picks = [...new Set(Object.values(rules.types).flatMap((r) => r.picks))];
  if (picks.length) {
    const { data } = await db.from("products").select("id").in("id", picks);
    const known = new Set((data ?? []).map((p) => p.id));
    for (const r of Object.values(rules.types)) r.picks = r.picks.filter((id) => known.has(id));
  }
  const { error } = await db.from("settings").upsert({ key: "finder_rules", value: rules, confirmed: true, updated_by: me.userId, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: t.errors.generic };
  await db.from("audit_log").insert({ actor_id: me.userId, action: "finder.rules", entity: "settings", entity_id: null, details: { budgets: rules.budgets } });
  updateTag(SETTINGS_TAG);
  revalidatePath("/admin/finder");
  return { ok: true };
}
