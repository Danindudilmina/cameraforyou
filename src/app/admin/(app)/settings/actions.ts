"use server";

import { revalidatePath, updateTag } from "next/cache";
import { SETTINGS_TAG } from "@/lib/catalogue/data";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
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
