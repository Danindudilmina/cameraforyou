"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { getBookingSettings } from "@/lib/booking/quote";
import { revalidatePath } from "next/cache";
import { cancelByCustomer, canViewBooking, facts, loadBooking, recordSlip, slipFolder } from "@/lib/booking/service";
import { clashFor, priceForDates } from "@/lib/booking/changes";
import { siteUrl } from "@/lib/booking/token";
import { formatDayTime, formatRs } from "@/lib/format";
import { ownerEmail, sendEmail } from "@/lib/messages/send";
import { ownerEmails } from "@/lib/messages/templates";
import { getFeatures } from "@/lib/features";
import { cleanReviewBody, firstName, gearSummary, validRating } from "@/lib/reviews";

/** Only the booking's own customer (private link, their phone, or their number entered) may act on it here. */
async function own(code: string, k: string | null) {
  const b = await loadBooking(code);
  if (!b) return null;
  const who = await canViewBooking(b, k);
  return who && who !== "staff" ? b : null;
}

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

export async function slipUploadLink(code: string, k: string | null, type: string): Promise<{ ok: true; path: string; token: string } | { ok: false }> {
  const b = await own(code, k);
  const ext = EXT[type];
  if (!b || b.status !== "awaiting_payment" || !ext) return { ok: false };
  const path = `${slipFolder(b)}${crypto.randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient().storage.from("slips").createSignedUploadUrl(path);
  if (error || !data) return { ok: false };
  return { ok: true, path, token: data.token };
}

export async function confirmSlip(code: string, k: string | null, path: string): Promise<{ ok: boolean }> {
  const b = await own(code, k);
  if (!b) return { ok: false };
  // The file must really be there before the owner is told.
  const folder = path.split("/")[0];
  const { data } = await createAdminClient().storage.from("slips").list(folder);
  if (!data?.some((f) => `${folder}/${f.name}` === path)) return { ok: false };
  return recordSlip(b, path);
}

export async function cancelBooking(code: string, k: string | null): Promise<{ ok: boolean }> {
  const b = await own(code, k);
  if (!b) return { ok: false };
  const r = await cancelByCustomer(b, await getBookingSettings());
  return { ok: r.ok };
}

// ---------------------------------------------------------------------------
// More time (extension requests): priced with the booking's own prices, checked for clashes.
// ---------------------------------------------------------------------------

const localTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

async function extensionCheck(code: string, k: string | null, newReturn: string) {
  const b = await own(code, k);
  if (!b || !["confirmed", "picked_up"].includes(b.status) || !localTime.test(newReturn)) return { ok: false as const, error: "generic" };
  const ret = new Date(`${newReturn}:00+05:30`);
  if (!(ret > new Date(b.returnAt))) return { ok: false as const, error: "tooLate" };
  const settings = await getBookingSettings();
  if (ret.getTime() - Date.now() > settings.maxDaysAhead * 86_400_000) return { ok: false as const, error: "notFree" };
  const price = await priceForDates(b, new Date(b.pickupAt), ret);
  const clash = await clashFor(b, new Date(b.pickupAt), ret);
  return { ok: true as const, b, ret, days: price.days - b.chargedDays, fee: Math.max(0, price.fee - b.rentalFee), free: !clash };
}

export async function extensionQuote(code: string, k: string | null, newReturn: string): Promise<{ ok: true; days: number; fee: string; free: boolean } | { ok: false; error: string }> {
  const r = await extensionCheck(code, k, newReturn);
  if (!r.ok) return r;
  return { ok: true, days: Math.max(1, r.days), fee: formatRs(r.fee), free: r.free };
}

export async function requestExtension(code: string, k: string | null, newReturn: string, note: string): Promise<{ ok: boolean; error?: string }> {
  const r = await extensionCheck(code, k, newReturn);
  if (!r.ok) return r;
  if (!r.free) return { ok: false, error: "notFree" };
  const db = createAdminClient();
  const { error } = await db.from("extension_requests").insert({
    booking_id: r.b.id,
    old_return_at: r.b.returnAt,
    new_return_at: r.ret.toISOString(),
    extra_days: Math.max(1, r.days),
    extra_fee: r.fee,
    customer_note: note.trim().slice(0, 500) || null,
  });
  if (error) return { ok: false, error: "generic" };
  const f = facts(r.b);
  await sendEmail({
    ...ownerEmails.extensionRequest({ ...f, link: `${siteUrl()}/admin/bookings/${r.b.code}#extension` }, { customer: r.b.customer.fullName, until: formatDayTime(r.ret), days: Math.max(1, r.days), fee: formatRs(r.fee) }),
    template: "owner_extension_request",
    to: ownerEmail(),
    bookingId: r.b.id,
  });
  revalidatePath(`/booking/${code}`);
  return { ok: true };
}

/**
 * Customer writes a review from their booking page. Only for a closed booking, once, and only
 * while Reviews is switched on. It waits for the owner's approval before anyone sees it.
 */
export async function submitReview(code: string, k: string | null, rating: number, body: string): Promise<{ ok: boolean; error?: "rating" | "generic" }> {
  if (!(await getFeatures()).reviews) return { ok: false, error: "generic" };
  if (!validRating(rating)) return { ok: false, error: "rating" };
  const b = await own(code, k);
  if (!b || b.status !== "closed") return { ok: false, error: "generic" };
  const db = createAdminClient();
  const { error } = await db.from("reviews").insert({
    booking_id: b.id,
    customer_id: b.customer.id,
    rating,
    body: cleanReviewBody(body) || null,
    display_name: firstName(b.customer.fullName),
    gear: gearSummary(b.items.map((i) => i.name)),
  });
  // Already written (one per booking): nothing to do.
  if (error && error.code !== "23505") return { ok: false, error: "generic" };
  revalidatePath(`/booking/${b.code}`);
  return { ok: true };
}
