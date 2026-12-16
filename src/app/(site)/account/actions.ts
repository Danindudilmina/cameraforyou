"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { sendLoginCode, verifyLoginCode } from "@/lib/customer";

export type Result = { ok: true; devCode?: string } | { ok: false; error: string };

export async function accountSendCode(email: string): Promise<Result> {
  const t = getMessages().checkout.details.errors;
  const r = await sendLoginCode(email);
  if (!r.ok) return { ok: false, error: r.reason === "tooMany" ? t.tooMany : r.reason === "email" ? t.email : t.send };
  return { ok: true, devCode: r.devCode };
}

export async function accountVerify(email: string, code: string): Promise<Result> {
  const userId = await verifyLoginCode(email, code);
  if (!userId) return { ok: false, error: getMessages().checkout.details.errors.code };
  // Someone who booked before signing in: link their customer record by the email they just proved.
  await createAdminClient().from("customers").update({ auth_user_id: userId }).eq("email", email.trim().toLowerCase()).is("auth_user_id", null);
  redirect("/account");
}

export async function accountSignOut() {
  await (await createClient()).auth.signOut();
  redirect("/account");
}
