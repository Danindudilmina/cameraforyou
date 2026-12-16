"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { getSignedInCustomer, isEmail, sendLoginCode, upsertCustomer, verifyLoginCode } from "@/lib/customer";
import { normalizePhone } from "@/lib/booking/rules";
import { CART_COOKIE } from "@/lib/booking/cart";
import { getBookingSettings } from "@/lib/booking/quote";
import { loadBooking, startBooking, submitBooking, type StartResult } from "@/lib/booking/service";
import { bookingToken } from "@/lib/booking/token";

export type Result = { ok: true; devCode?: string } | { ok: false; error: string; field?: string };

const details = z.object({
  fullName: z.string().trim().min(3).max(120),
  phone: z.string().trim().max(30),
  email: z.string().trim().max(254),
  purpose: z.string().trim().max(200),
  note: z.string().trim().max(1000),
});
export type DetailsInput = z.input<typeof details>;

function checkDetails(input: DetailsInput, needEmail: boolean): { ok: true; v: z.output<typeof details> & { phoneE164: string } } | { ok: false; error: string; field: string } {
  const t = getMessages().checkout.details.errors;
  const parsed = details.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.name, field: "fullName" };
  const phoneE164 = normalizePhone(parsed.data.phone);
  if (!phoneE164) return { ok: false, error: t.phone, field: "phone" };
  if (needEmail && !isEmail(parsed.data.email.toLowerCase())) return { ok: false, error: t.email, field: "email" };
  return { ok: true, v: { ...parsed.data, phoneE164 } };
}

function startError(r: Extract<StartResult, { ok: false }>): string {
  const t = getMessages().checkout;
  switch (r.reason) {
    case "unavailable":
      return fill(t.notice.unavailable, { name: r.name ?? "" });
    case "tooSoon":
      return t.notice.tooSoon;
    case "blocked":
      return t.details.errors.blocked;
    case "noDates":
      return t.notice.noDates;
    case "empty":
      return t.notice.empty;
    default:
      return t.notice.generic;
  }
}

/** Step 1a: check the details and email a sign-in code. */
export async function sendCode(input: DetailsInput): Promise<Result> {
  const checked = checkDetails(input, true);
  if (!checked.ok) return checked;
  const t = getMessages().checkout.details.errors;
  const r = await sendLoginCode(checked.v.email);
  if (!r.ok) return { ok: false, error: r.reason === "tooMany" ? t.tooMany : r.reason === "email" ? t.email : t.send, field: r.reason === "email" ? "email" : undefined };
  return { ok: true, devCode: r.devCode };
}

/** Step 1b: check the code, sign in, save the customer and hold the gear. */
export async function verifyAndStart(input: DetailsInput, code: string): Promise<Result> {
  const checked = checkDetails(input, true);
  if (!checked.ok) return checked;
  const userId = await verifyLoginCode(checked.v.email, code);
  if (!userId) return { ok: false, error: getMessages().checkout.details.errors.code, field: "code" };
  const customer = await upsertCustomer(userId, checked.v.email, { fullName: checked.v.fullName, phone: checked.v.phoneE164 });
  return begin(customer, checked.v);
}

/** Step 1 for someone already signed in. */
export async function continueSignedIn(input: DetailsInput): Promise<Result> {
  const me = await getSignedInCustomer();
  if (!me) return { ok: false, error: getMessages().checkout.notice.generic };
  const checked = checkDetails({ ...input, email: me.email }, false);
  if (!checked.ok) return checked;
  const db = createAdminClient();
  await db
    .from("customers")
    .update({ phone: checked.v.phoneE164, ...(me.verification === "verified" ? {} : { full_name: checked.v.fullName }) })
    .eq("id", me.id);
  return begin({ ...me, phone: checked.v.phoneE164 }, checked.v);
}

async function begin(customer: Awaited<ReturnType<typeof upsertCustomer>>, v: { purpose: string; note: string }): Promise<Result> {
  const r = await startBooking(customer, { purpose: v.purpose || null, note: v.note || null });
  if (!r.ok) return { ok: false, error: startError(r) };
  redirect(r.needsId ? `/checkout/verify?b=${r.code}` : `/checkout/review?b=${r.code}`);
}

export async function signOutCustomer() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/checkout");
}

// ---------------------------------------------------------------------------
// Step 2: ID photos. The browser uploads straight to private storage through one-time links made here.
// ---------------------------------------------------------------------------
const PARTS = { nic: ["front", "back", "selfie"], passport: ["front", "selfie"] } as const;

async function ownHeldBooking(code: string) {
  const me = await getSignedInCustomer();
  const b = await loadBooking(code);
  if (!me || !b || b.customer.id !== me.id) return null;
  return { me, b };
}

export async function idUploadLinks(code: string, docType: "nic" | "passport"): Promise<{ ok: true; uploads: { part: string; path: string; token: string }[] } | { ok: false }> {
  const own = await ownHeldBooking(code);
  if (!own || own.b.status !== "held" || !(docType in PARTS)) return { ok: false };
  const storage = createAdminClient().storage.from("identity");
  const folder = `${own.me.id}/${crypto.randomUUID()}`;
  const uploads = [];
  for (const part of PARTS[docType]) {
    const path = `${folder}/${part}.jpg`;
    const { data, error } = await storage.createSignedUploadUrl(path);
    if (error || !data) return { ok: false };
    uploads.push({ part, path, token: data.token });
  }
  return { ok: true, uploads };
}

export async function recordId(code: string, docType: "nic" | "passport", paths: Record<string, string>): Promise<Result> {
  const own = await ownHeldBooking(code);
  const t = getMessages().checkout;
  if (!own || own.b.status !== "held") return { ok: false, error: t.holdExpired };
  const needed = PARTS[docType];
  const prefix = `${own.me.id}/`;
  if (!needed || needed.some((p) => !paths[p]?.startsWith(prefix) || paths[p].includes(".."))) return { ok: false, error: t.verify.missing };

  // Make sure every file really arrived.
  const storage = createAdminClient().storage.from("identity");
  const folder = paths[needed[0]].split("/").slice(0, 2).join("/");
  const { data: files } = await storage.list(folder);
  const have = new Set((files ?? []).map((f) => `${folder}/${f.name}`));
  if (needed.some((p) => !have.has(paths[p]))) return { ok: false, error: t.verify.missing };

  const db = createAdminClient();
  const { error } = await db.from("identity_documents").insert({
    customer_id: own.me.id,
    doc_type: docType,
    front_path: paths.front,
    back_path: paths.back ?? null,
    selfie_path: paths.selfie,
    status: "pending",
  });
  if (error) return { ok: false, error: t.notice.generic };
  await db.from("customers").update({ verification: "pending" }).eq("id", own.me.id);
  redirect(`/checkout/review?b=${code}`);
}

// ---------------------------------------------------------------------------
// Step 3: send the booking.
// ---------------------------------------------------------------------------
export async function sendBooking(code: string, agreed: boolean): Promise<Result> {
  const t = getMessages().checkout;
  if (!agreed) return { ok: false, error: t.review.termsRequired, field: "terms" };
  const own = await ownHeldBooking(code);
  if (!own) return { ok: false, error: t.notice.generic };
  const r = await submitBooking(own.b, await getBookingSettings());
  if (!r.ok) return { ok: false, error: r.reason === "expired" ? t.holdExpired : r.reason === "unavailable" ? fill(t.notice.unavailable, { name: own.b.items[0]?.name ?? "" }) : t.notice.generic };
  (await cookies()).delete(CART_COOKIE);
  redirect(`/booking/${code}?k=${bookingToken(own.b.id)}&done=1`);
}
