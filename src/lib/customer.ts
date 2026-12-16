import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, emailConfigured } from "@/lib/messages/send";
import { loginCodeEmail } from "@/lib/messages/templates";

export type Customer = {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  verification: "unverified" | "pending" | "verified" | "rejected";
  flag: "none" | "needs_approval" | "do_not_rent";
};

/** The signed-in person (any role), or null. */
export const getSignedInUser = cache(async (): Promise<{ id: string; email: string } | null> => {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const c = data?.claims;
  return c?.sub ? { id: c.sub, email: String(c.email ?? "") } : null;
});

/** The customer record of the signed-in person, or null. */
export const getSignedInCustomer = cache(async (): Promise<Customer | null> => {
  const user = await getSignedInUser();
  if (!user) return null;
  const { data } = await createAdminClient()
    .from("customers")
    .select("id, full_name, phone, email, verification, flag")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  return data
    ? { id: data.id, fullName: data.full_name, phone: data.phone, email: data.email, verification: data.verification, flag: data.flag }
    : null;
});

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const isEmail = (s: string) => EMAIL.test(s) && s.length <= 254;

/**
 * Emails a sign-in code (6 to 8 digits, as set in Supabase). The account is created on first use (no password).
 * Limited to 3 codes per email per 15 minutes.
 * Returns devCode only on a development computer where email is not set up yet.
 */
export async function sendLoginCode(rawEmail: string): Promise<{ ok: true; devCode?: string } | { ok: false; reason: "email" | "tooMany" | "send" }> {
  const email = rawEmail.trim().toLowerCase();
  if (!isEmail(email)) return { ok: false, reason: "email" };
  const db = createAdminClient();

  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const { count } = await db
    .from("message_log")
    .select("id", { count: "exact", head: true })
    .eq("template", "login_code")
    .eq("recipient", email)
    .gte("created_at", since);
  if ((count ?? 0) >= 3) return { ok: false, reason: "tooMany" };

  // Create the sign-in account if this email is new (already confirmed: the code proves it).
  const created = await db.auth.admin.createUser({ email, email_confirm: true });
  if (created.error && !/already|registered|exists/i.test(created.error.message)) return { ok: false, reason: "send" };

  const link = await db.auth.admin.generateLink({ type: "magiclink", email });
  const code = link.data?.properties?.email_otp;
  if (link.error || !code) return { ok: false, reason: "send" };

  const result = await sendEmail({ ...loginCodeEmail(code), template: "login_code", to: email, sensitive: true });
  if (!result.ok) {
    if (!emailConfigured() && process.env.NODE_ENV === "development") return { ok: true, devCode: code };
    return { ok: false, reason: "send" };
  }
  return { ok: true };
}

/** Checks the code and signs the person in on this browser. Returns the sign-in account id. */
export async function verifyLoginCode(rawEmail: string, code: string): Promise<string | null> {
  const email = rawEmail.trim().toLowerCase();
  if (!/^\d{6,10}$/.test(code.trim())) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: "email" });
  return error || !data.user ? null : data.user.id;
}

/**
 * Links the sign-in account to a customer record (found by account, then by email), creating it if
 * needed. A verified customer's name stays as checked against their ID.
 */
export async function upsertCustomer(authUserId: string, email: string, v: { fullName: string; phone: string }): Promise<Customer> {
  const db = createAdminClient();
  const cols = "id, full_name, phone, email, verification, flag";
  let { data: row } = await db.from("customers").select(cols).eq("auth_user_id", authUserId).maybeSingle();
  if (!row) ({ data: row } = await db.from("customers").select(cols).eq("email", email.toLowerCase()).maybeSingle());
  if (row) {
    const update = { auth_user_id: authUserId, phone: v.phone, ...(row.verification === "verified" ? {} : { full_name: v.fullName }) };
    const { data, error } = await db.from("customers").update(update).eq("id", row.id).select(cols).single();
    if (error) throw new Error(error.message);
    row = data;
  } else {
    const { data, error } = await db
      .from("customers")
      .insert({ auth_user_id: authUserId, email: email.toLowerCase(), full_name: v.fullName, phone: v.phone })
      .select(cols)
      .single();
    if (error) throw new Error(error.message);
    row = data;
  }
  return { id: row!.id, fullName: row!.full_name, phone: row!.phone, email: row!.email, verification: row!.verification, flag: row!.flag };
}
