"use server";

import { revalidatePath, updateTag } from "next/cache";
import { SETTINGS_TAG } from "@/lib/catalogue/data";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { FEATURE_KEYS } from "@/lib/features-shared";
import { settingSchemas, type SettingKey } from "@/lib/settings/definitions";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";

export type SaveResult = { ok: true } | { ok: false; error: string };

const keySchema = z.enum(Object.keys(settingSchemas) as [SettingKey, ...SettingKey[]]);

/** Owner only. The value is checked against its rule shape on the server before saving. */
export async function saveSetting(key: string, value: unknown, confirmed: boolean): Promise<SaveResult> {
  const t = getMessages().admin.settings;
  const session = await requireStaff(["owner"]);

  const parsedKey = keySchema.safeParse(key);
  if (!parsedKey.success) return { ok: false, error: fill(t.invalid, { reason: "unknown setting" }) };

  const parsedValue = settingSchemas[parsedKey.data].safeParse(value);
  if (!parsedValue.success) {
    return { ok: false, error: fill(t.invalid, { reason: parsedValue.error.issues.map((i) => i.message).join("; ") }) };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("settings")
    .update({ value: parsedValue.data, confirmed: Boolean(confirmed), updated_by: session.userId, updated_at: new Date().toISOString() })
    .eq("key", parsedKey.data);
  if (error) return { ok: false, error: fill(t.invalid, { reason: error.message }) };

  revalidatePath("/admin/settings");
  updateTag(SETTINGS_TAG);
  return { ok: true };
}

/** Owner only. Switches one Phase 6 feature on or off (Settings → Features on or off). */
export async function saveFeature(key: string, on: boolean): Promise<SaveResult> {
  const t = getMessages().admin.settings;
  const session = await requireStaff(["owner"]);
  const parsed = z.enum(FEATURE_KEYS).safeParse(key);
  if (!parsed.success || typeof on !== "boolean") return { ok: false, error: fill(t.invalid, { reason: "unknown feature" }) };
  const db = createAdminClient();
  const { data } = await db.from("settings").select("value").eq("key", "features").maybeSingle();
  const value = { ...Object.fromEntries(FEATURE_KEYS.map((k) => [k, false])), ...((data?.value ?? {}) as object), [parsed.data]: on };
  const { error } = await db.from("settings").upsert({ key: "features", value, confirmed: true, updated_by: session.userId, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: fill(t.invalid, { reason: error.message }) };
  await db.from("audit_log").insert({ actor_id: session.userId, action: "feature.switch", entity: "settings", entity_id: null, details: { feature: parsed.data, on } });
  revalidatePath("/admin", "layout");
  updateTag(SETTINGS_TAG);
  return { ok: true };
}
