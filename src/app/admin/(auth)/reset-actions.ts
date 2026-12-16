"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireStaff } from "@/lib/auth";
import { sendEmail } from "@/lib/messages/send";
import { siteUrl } from "@/lib/booking/token";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";

/*
 * Forgotten admin password: email link (works once, 1 hour) → authenticator code → new password.
 * The reply never says whether an email belongs to an admin.
 */

export type ResetState = { sent?: boolean; error?: string; fieldErrors?: Record<string, string> } | null;
const t = getMessages().admin.reset;

export async function requestReset(_prev: ResetState, form: FormData): Promise<ResetState> {
  const parsed = z.email().safeParse(String(form.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) return { fieldErrors: { email: getMessages().admin.login.wrong } };
  const email = parsed.data;
  const db = createAdminClient();

  const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
  const user = list?.users.find((u) => u.email?.toLowerCase() === email);
  if (!user) return { sent: true };
  const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (!profile || !["owner", "staff", "partner"].includes(profile.role)) return { sent: true };

  // At most one link every 5 minutes.
  const { count } = await db
    .from("audit_log")
    .select("id", { count: "exact", head: true })
    .eq("action", "password.reset_requested")
    .eq("entity_id", user.id)
    .gte("created_at", new Date(Date.now() - 5 * 60_000).toISOString());
  if (count) return { sent: true };

  const { data: link, error } = await db.auth.admin.generateLink({ type: "recovery", email });
  if (error || !link.properties?.hashed_token) return { sent: true };
  await db.from("audit_log").insert({ actor_id: user.id, action: "password.reset_requested", entity: "profiles", entity_id: user.id });
  const url = `${siteUrl()}/admin/reset?t=${encodeURIComponent(link.properties.hashed_token)}`;
  await sendEmail({ template: "admin_password_reset", to: email, subject: t.emailSubject, text: fill(t.emailBody, { link: url }), sensitive: true });
  return { sent: true };
}

/** Button press on the emailed link (not the link itself, so email scanners can't use it up). */
export async function openResetLink(form: FormData): Promise<void> {
  const token = String(form.get("t") ?? "");
  if (!/^[A-Za-z0-9_-]{10,200}$/.test(token)) redirect("/admin/reset?expired=1");
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: token, type: "recovery" });
  if (error) redirect("/admin/reset?expired=1");
  redirect("/admin/verify?next=password");
}

const passwordSchema = z
  .object({ password: z.string().min(12, t.tooShort).max(200), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: t.mismatch, path: ["confirm"] });

export async function setNewPassword(_prev: ResetState, form: FormData): Promise<ResetState> {
  const me = await requireStaff();
  const parsed = passwordSchema.safeParse({ password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { fieldErrors };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: fill(t.failed, { reason: error.message }) };
  await createAdminClient().from("audit_log").insert({ actor_id: me.userId, action: "password.changed", entity: "profiles", entity_id: me.userId });
  redirect("/admin/more?done=password");
}
