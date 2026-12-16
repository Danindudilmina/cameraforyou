"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { findOrCreateCustomer, isEmail } from "@/lib/customer";
import { ownBooking } from "@/lib/booking/checkout";
import { rememberMine } from "@/lib/booking/mine";
import { normalizePhone } from "@/lib/booking/rules";
import { CART_COOKIE } from "@/lib/booking/cart";
import { getBookingSettings } from "@/lib/booking/quote";
import { startBooking, submitBooking, type StartResult } from "@/lib/booking/service";
import { bookingToken } from "@/lib/booking/token";

export type Result = { ok: true } | { ok: false; error: string; field?: string };

const details = z.object({
  fullName: z.string().trim().min(3).max(120),
  phone: z.string().trim().max(30),
  email: z.string().trim().max(254),
  whatsapp: z.boolean(),
  purpose: z.string().trim().max(200),
  note: z.string().trim().max(1000),
});
export type DetailsInput = z.input<typeof details>;

function startError(r: Extract<StartResult, { ok: false }>): string {
  const t = getMessages().checkout;
  switch (r.reason) {
    case "unavailable":
      return fill(t.notice.unavailable, { name: r.name ?? "" });
    case "tooSoon":
      return t.notice.tooSoon;
    case "couponGone":
      return fill(t.notice.couponGone, { code: r.name ?? "" });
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

/**
 * Step 1: name, WhatsApp number, email (optional) and WhatsApp consent. We need a way to reach
 * them: an email, or a ticked WhatsApp box. Holds the gear and saves the booking on this phone.
 */
export async function startCheckout(input: DetailsInput): Promise<Result> {
  const t = getMessages().checkout.details.errors;
  const parsed = details.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.name, field: "fullName" };
  const v = parsed.data;
  const phone = normalizePhone(v.phone);
  if (!phone) return { ok: false, error: t.phone, field: "phone" };
  const email = v.email.toLowerCase();
  if (email && !isEmail(email)) return { ok: false, error: t.email, field: "email" };
  if (!email && !v.whatsapp) return { ok: false, error: t.reach, field: "whatsapp" };

  const customer = await findOrCreateCustomer({ fullName: v.fullName, phone, email: email || null, whatsapp: v.whatsapp });
  const r = await startBooking(customer, { purpose: v.purpose || null, note: v.note || null });
  if (!r.ok) return { ok: false, error: startError(r) };
  await rememberMine(r.code, r.id);
  redirect(r.needsId ? `/checkout/verify?b=${r.code}` : `/checkout/review?b=${r.code}`);
}

// ---------------------------------------------------------------------------
// Step 2: ID photos. The browser uploads straight to private storage through one-time links made here.
// ---------------------------------------------------------------------------
const PARTS = { nic: ["front", "back", "selfie"], passport: ["front", "selfie"] } as const;

async function ownHeldBooking(code: string) {
  const b = await ownBooking(code);
  return b ? { me: b.customer, b } : null;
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
