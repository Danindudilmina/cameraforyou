"use server";

import { createHash, timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ownerExists } from "@/lib/owner";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";

export type FormState = { error?: string; fieldErrors?: Record<string, string> } | null;

const t = getMessages().admin;

// ---------------------------------------------------------------------------
// Sign in with email and password. Two-step verification follows on /admin/verify.
// ---------------------------------------------------------------------------
const loginSchema = z.object({ email: z.email(), password: z.string().min(1) });

export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: t.login.wrong };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.status === 429) return { error: t.login.tooMany };
    return { error: t.login.wrong };
  }
  redirect("/admin/verify");
}

// ---------------------------------------------------------------------------
// First owner account. Works only while no owner exists, and only with the setup code.
// ---------------------------------------------------------------------------
const setupSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
  email: z.email("Enter an email address like name@example.com"),
  password: z.string().min(12, "Use at least 12 characters").max(200),
  code: z.string().trim().min(1, "Enter the setup code"),
});

function sameSecret(a: string, b: string) {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export async function createOwner(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = setupSchema.safeParse({
    fullName: form.get("fullName"),
    email: form.get("email"),
    password: form.get("password"),
    code: form.get("code"),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { fieldErrors };
  }

  const expected = process.env.OWNER_SETUP_CODE;
  if (!expected || !sameSecret(parsed.data.code, expected)) return { fieldErrors: { code: t.setup.wrongCode } };
  if (await ownerExists()) return { error: t.setup.done };

  const admin = createAdminClient();
  const { data: created, error } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.fullName },
  });
  if (error || !created.user) return { error: fill(t.setup.failed, { reason: error?.message ?? "unknown" }) };

  const userId = created.user.id;
  const { error: profileError } = await admin
    .from("profiles")
    .upsert({ id: userId, role: "owner", full_name: parsed.data.fullName });
  if (profileError) return { error: fill(t.setup.failed, { reason: profileError.message }) };

  await admin.from("audit_log").insert({ actor_id: userId, action: "owner.created", entity: "profiles", entity_id: userId });

  const supabase = await createClient();
  await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
  redirect("/admin/verify");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}
