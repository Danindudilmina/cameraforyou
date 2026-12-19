"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailCatalogue } from "@/lib/messages/catalogue";
import { getMessages } from "@/i18n";

export type Result = { ok: true } | { ok: false; error: string };

/** Save the owner's wording for one email; empty subject and body go back to the built-in wording. */
export async function saveTemplate(id: string, subject: string, body: string): Promise<Result> {
  const me = await requireStaff(["owner"]);
  const def = emailCatalogue().find((t) => t.id === id);
  if (!def) return { ok: false, error: "Unknown message." };
  const s = subject.trim().slice(0, 200);
  const b = body.trim().slice(0, 5000);
  const unknown = [...`${s} ${b}`.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((p) => !def.placeholders.includes(p));
  if (unknown.length) return { ok: false, error: `These can't be filled in: ${[...new Set(unknown)].map((p) => `{${p}}`).join(", ")}` };
  if ((s && !b) || (!s && b)) return { ok: false, error: "Fill in both the subject and the message, or clear both." };
  const db = createAdminClient();
  const { data } = await db.from("settings").select("value").eq("key", "message_templates").single();
  const all = { ...((data?.value as Record<string, unknown>) ?? {}) };
  if (s && b) all[id] = { subject: s, body: b };
  else delete all[id];
  const { error } = await db.from("settings").update({ value: all, updated_by: me.userId, updated_at: new Date().toISOString() }).eq("key", "message_templates");
  if (error) return { ok: false, error: error.message };
  await db.from("audit_log").insert({ actor_id: me.userId, action: "message_template.save", entity: "settings", entity_id: "message_templates", details: { id, reset: !s } });
  revalidatePath("/admin/settings/messages");
  return { ok: true };
}

/** Save the owner's wording for one WhatsApp message; empty goes back to the built-in wording. */
export async function saveWaText(id: string, body: string): Promise<Result> {
  const me = await requireStaff(["owner"]);
  const def = emailCatalogue().find((t) => t.id === id);
  if (!def || !getMessages().emails.wa[id]) return { ok: false, error: "Unknown message." };
  const b = body.trim().slice(0, 1000);
  const unknown = [...b.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((p) => p !== "linkLine" && !def.placeholders.includes(p));
  if (unknown.length) return { ok: false, error: `These can't be filled in: ${[...new Set(unknown)].map((p) => `{${p}}`).join(", ")}` };
  const db = createAdminClient();
  const { data } = await db.from("settings").select("value").eq("key", "message_templates").single();
  const all = { ...((data?.value as Record<string, unknown>) ?? {}) };
  if (b) all[`wa_${id}`] = { body: b };
  else delete all[`wa_${id}`];
  const { error } = await db.from("settings").update({ value: all, updated_by: me.userId, updated_at: new Date().toISOString() }).eq("key", "message_templates");
  if (error) return { ok: false, error: error.message };
  await db.from("audit_log").insert({ actor_id: me.userId, action: "message_template.save", entity: "settings", entity_id: "message_templates", details: { id: `wa_${id}`, reset: !b } });
  revalidatePath("/admin/settings/messages");
  return { ok: true };
}
