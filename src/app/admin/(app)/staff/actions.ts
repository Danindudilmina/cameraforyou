"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/messages/send";
import { siteUrl } from "@/lib/booking/token";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";

/*
 * Staff accounts (owner only). The owner adds a person by name and email; they get a one-time
 * link (1 hour) to add the authenticator app and choose their own password. Nobody, the owner
 * included, ever sees or types a staff password. Removing access takes effect on their next tap.
 */

export type StaffState = { ok?: boolean; link?: string; emailed?: boolean; error?: string; fieldErrors?: Record<string, string> } | null;

const t = () => getMessages().admin.staff;

async function setupLink(email: string): Promise<string | null> {
  const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "recovery", email });
  if (error || !data.properties?.hashed_token) return null;
  return `${siteUrl()}/admin/reset?t=${encodeURIComponent(data.properties.hashed_token)}`;
}

async function sendSetup(email: string, name: string, link: string): Promise<boolean> {
  const r = await sendEmail({ template: "staff_invite", to: email, subject: t().emailSubject, text: fill(t().emailBody, { name, link }), sensitive: true });
  return r.ok;
}

const addSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.email().max(254),
});

export async function addStaff(_prev: StaffState, form: FormData): Promise<StaffState> {
  const me = await requireStaff(["owner"]);
  const parsed = addSchema.safeParse({ fullName: form.get("fullName"), email: String(form.get("email") ?? "").trim().toLowerCase() });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.path[0] === "email" ? t().badEmail : t().badName;
    return { fieldErrors };
  }
  const { fullName, email } = parsed.data;
  if (email === me.email.toLowerCase()) return { fieldErrors: { email: t().notYours } };
  const db = createAdminClient();

  // Already a sign-in (e.g. booked as a customer before)? Reuse it; otherwise create one with no password.
  const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
  let user = list?.users.find((u) => u.email?.toLowerCase() === email) ?? null;
  if (user) {
    const { data: prof } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (prof?.role === "owner") return { fieldErrors: { email: t().notYours } };
    await db.auth.admin.updateUserById(user.id, { ban_duration: "none" });
  } else {
    const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: fullName } });
    if (error || !data.user) return { error: fill(t().failed, { reason: error?.message ?? "unknown" }) };
    user = data.user;
  }
  const { error: pe } = await db.from("profiles").upsert({ id: user.id, role: "staff", full_name: fullName, location_id: null });
  if (pe) return { error: fill(t().failed, { reason: pe.message }) };
  await db.from("audit_log").insert({ actor_id: me.userId, action: "staff.added", entity: "profiles", entity_id: user.id, details: { email } });

  const link = await setupLink(email);
  if (!link) return { error: fill(t().failed, { reason: "link" }) };
  const emailed = await sendSetup(email, fullName, link);
  revalidatePath("/admin/staff");
  return { ok: true, link, emailed };
}

/** A fresh one-hour setup link, e.g. when the first one ran out or the person lost their authenticator. */
export async function newSetupLink(id: string): Promise<StaffState> {
  const me = await requireStaff(["owner"]);
  const db = createAdminClient();
  const { data: prof } = await db.from("profiles").select("role, full_name").eq("id", id).maybeSingle();
  if (!prof || prof.role !== "staff") return { error: t().notStaff };
  const { data: u } = await db.auth.admin.getUserById(id);
  const email = u.user?.email;
  if (!email) return { error: t().notStaff };
  // A lost authenticator: remove it, so the link lets them add one again.
  const { data: factors } = await db.auth.admin.mfa.listFactors({ userId: id });
  for (const f of factors?.factors ?? []) await db.auth.admin.mfa.deleteFactor({ userId: id, id: f.id });
  const link = await setupLink(email);
  if (!link) return { error: fill(t().failed, { reason: "link" }) };
  const emailed = await sendSetup(email, prof.full_name ?? "", link);
  await db.from("audit_log").insert({ actor_id: me.userId, action: "staff.new_link", entity: "profiles", entity_id: id });
  return { ok: true, link, emailed };
}

/** Takes away admin access at once and blocks the sign-in. History (who did what) stays. */
export async function removeStaff(id: string): Promise<StaffState> {
  const me = await requireStaff(["owner"]);
  const db = createAdminClient();
  const { data: prof } = await db.from("profiles").select("role").eq("id", id).maybeSingle();
  if (!prof || prof.role !== "staff") return { error: t().notStaff };
  await db.from("profiles").update({ role: "customer" }).eq("id", id);
  await db.auth.admin.updateUserById(id, { ban_duration: "876000h" });
  await db.from("audit_log").insert({ actor_id: me.userId, action: "staff.removed", entity: "profiles", entity_id: id });
  revalidatePath("/admin/staff");
  return { ok: true };
}
