"use server";

import { redirect, RedirectType } from "next/navigation";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { emailTaken, findCustomerByPhone, findOrCreateCustomer, isEmail } from "@/lib/customer";
import { ownBooking } from "@/lib/booking/checkout";
import { releaseOwnHolds } from "@/lib/booking/own-hold";
import { bringMineBack, keepNumber, rememberMine } from "@/lib/booking/mine";
import { normalizePhone } from "@/lib/booking/rules";
import { CART_COOKIE } from "@/lib/booking/cart";
import { getBookingSettings } from "@/lib/booking/quote";
import { startBooking, submitBooking, type PayChoice, type StartResult } from "@/lib/booking/service";
import { bookingToken, deviceTag } from "@/lib/booking/token";
import { createNumberLimit } from "@/lib/number-limit";

export type Result = { ok: true } | { ok: false; error: string; field?: string };

const details = z.object({
  fullName: z.string().trim().max(120),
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

/** What Account shows of a known customer. `full` tells it apart from the masked details some devices still keep. */
export type ShownDetails = { name: string; email: string; whatsapp: boolean; full: true };

const numberLimit = createNumberLimit();

/** False when this visitor has asked about too many different numbers. */
async function mayAsk(phone: string): Promise<boolean> {
  const h = await headers();
  // Netlify's own header first: a visitor can't write that one themselves.
  const visitor = h.get("x-nf-client-connection-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  return numberLimit(visitor, phone);
}

/**
 * Details, first part (owner decision, 19 Dec 2026): the WhatsApp number alone. A number we know
 * goes straight on; a new one also asks for a name. A known one opens
 * everything on this device: full details and all its bookings (owner, 24 Dec 2026, knowing anyone can
 * type a number; mayAsk only slows down trying many). Also used by "Your details" on Account.
 */
export async function checkPhone(raw: string): Promise<{ ok: true; tag: string; known: ShownDetails | null } | { ok: false; error: string }> {
  const phone = normalizePhone(raw.slice(0, 30));
  if (!phone) return { ok: false, error: getMessages().checkout.details.errors.phone };
  if (!(await mayAsk(phone))) return { ok: false, error: getMessages().checkout.details.errors.tooMany };
  const c = await findCustomerByPhone(phone);
  await keepNumber(c && phone);
  if (!c) return { ok: true, tag: deviceTag(phone), known: null };
  await bringMineBack(phone);
  return { ok: true, tag: deviceTag(phone), known: { name: c.fullName, email: c.email ?? "", whatsapp: c.whatsappOptIn, full: true } };
}

/**
 * Details: WhatsApp number, and for a new customer their name, email (optional, owner 24 Dec 2026) and WhatsApp
 * consent (unticked by default). One of the two is needed, so we can reach them. Holds the gear and saves the booking on this phone. ID is checked
 * in person at pickup, so there is no ID step.
 */
export async function startCheckout(input: DetailsInput): Promise<Result> {
  const t = getMessages().checkout.details.errors;
  const parsed = details.safeParse(input);
  if (!parsed.success) return { ok: false, error: t.name, field: "fullName" };
  const v = parsed.data;
  const phone = normalizePhone(v.phone);
  if (!phone) return { ok: false, error: t.phone, field: "phone" };

  if (!(await mayAsk(phone))) return { ok: false, error: t.tooMany, field: "phone" };

  const email = v.email.toLowerCase();
  let customer = await findCustomerByPhone(phone);
  if (customer) {
    // Returning customer: a missing email or a newly ticked WhatsApp consent is added.
    if ((!customer.email && isEmail(email)) || (v.whatsapp && !customer.whatsappOptIn))
      customer = await findOrCreateCustomer({ fullName: customer.fullName, phone, email: !customer.email && isEmail(email) ? email : null, whatsapp: v.whatsapp || customer.whatsappOptIn });
  } else {
    if (v.fullName.length < 3) return { ok: false, error: t.name, field: "fullName" };
    if (email && !isEmail(email)) return { ok: false, error: t.email, field: "email" };
    if (!email && !v.whatsapp) return { ok: false, error: t.reach, field: "whatsapp" };
    // The email would be left off (it is on another record), so WhatsApp must be the way to reach them.
    if (email && !v.whatsapp && (await emailTaken(email))) return { ok: false, error: t.emailUsed, field: "email" };
    customer = await findOrCreateCustomer({ fullName: v.fullName, phone, email: email || null, whatsapp: v.whatsapp });
  }
  const r = await startBooking(customer, { purpose: v.purpose || null, note: v.note || null });
  if (!r.ok) return { ok: false, error: startError(r) };
  await rememberMine(r.code, r.id);
  redirect(`/checkout/review?b=${r.code}`);
}

async function ownHeldBooking(code: string) {
  const b = await ownBooking(code);
  return b ? { me: b.customer, b } : null;
}

/** "Cancel this booking" on the Booking page and on Review: nothing was sent, so only the held gear is freed. The browser empties the cart. */
export async function cancelStarted(): Promise<{ ok: boolean }> {
  return { ok: await releaseOwnHolds() };
}

// ---------------------------------------------------------------------------
// Step 3: send the booking.
// ---------------------------------------------------------------------------
export async function sendBooking(code: string, agreed: boolean, pay: PayChoice): Promise<Result> {
  const t = getMessages().checkout;
  if (!agreed) return { ok: false, error: t.review.termsRequired, field: "terms" };
  const own = await ownHeldBooking(code);
  if (!own) return { ok: false, error: t.notice.generic };
  const settings = await getBookingSettings();
  // While an advance is asked for, "pay at pickup" is not offered, whatever the browser sends.
  const r = await submitBooking(own.b, settings, pay === "pickup" && !settings.advanceOn ? "pickup" : "now");
  if (!r.ok)
    return {
      ok: false,
      error: r.reason === "expired" ? t.holdExpired : r.reason === "unavailable" ? fill(t.notice.unavailable, { name: own.b.items[0]?.name ?? "" }) : t.notice.generic,
    };
  (await cookies()).delete(CART_COOKIE);
  // Replaces the review step: back must not return to a booking that is already sent.
  redirect(`/booking/${code}?k=${bookingToken(own.b.id)}&done=1`, RedirectType.replace);
}
