"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { colomboDateKey, formatDayTime, formatRs } from "@/lib/format";
import { facts, loadBooking } from "@/lib/booking/service";
import { completeCheckIn, completePickup, completeReturn, handoverUploadLink, markMoneySent, type UploadTarget } from "@/lib/booking/handover";
import { applyDates, clashFor, priceForDates } from "@/lib/booking/changes";
import { moneyState } from "@/lib/booking/counter";
import { staffDiscount } from "@/lib/booking/breakdown";
import { sendEmail } from "@/lib/messages/send";
import { customerEmails } from "@/lib/messages/templates";
import { freeAlertsSoon } from "@/lib/alerts";
import { addableGear, addGearBeforePickup, removePickupItem, type AddableResult } from "@/lib/booking/pickup-changes";
import { changeItem, itemChoices, type ChoicesResult } from "@/lib/booking/change-item";
import { CHANGE_REASONS } from "@/lib/booking/change-price";

/*
 * Counter actions: each checks the role on the server, loads the booking fresh, and records who
 * did what in the activity log.
 */

export type Result = { ok: true } | { ok: false; error: string };

/** While the price can still change: the same as on the booking page. */
const DISCOUNT_STATUSES = ["awaiting_review", "awaiting_payment", "payment_review", "confirmed", "picked_up"];

const codeOk = (c: string) => /^CFY-[A-Z2-9]{4,6}$/.test(c);

function refresh(code: string) {
  revalidatePath("/admin/today");
  revalidatePath("/admin/calendar");
  revalidatePath("/admin/bookings");
  revalidatePath(`/admin/bookings/${code}`);
}

async function audit(actor: string, action: string, code: string, details: Record<string, unknown> = {}) {
  await createAdminClient().from("audit_log").insert({ actor_id: actor, action, entity: "bookings", entity_id: code, details });
}

export async function counterUploadLink(code: string, kind: "pickup" | "return", target: UploadTarget) {
  await requireStaff(["owner", "staff"]);
  if (!codeOk(code) || !["pickup", "return"].includes(kind) || !["photo", "signature", "slip"].includes(target)) return null;
  const b = await loadBooking(code);
  if (!b || !["confirmed", "picked_up", "returned"].includes(b.status)) return null;
  return handoverUploadLink(b, kind, target);
}

export async function finishPickup(code: string, input: unknown): Promise<Result> {
  const me = await requireStaff(["owner", "staff"]);
  const b = codeOk(code) ? await loadBooking(code) : null;
  if (!b) return { ok: false, error: "Booking not found." };
  const r = await completePickup(b, me, input);
  if (r.ok) refresh(code);
  return r;
}

/** Items back (Part B step 1): receipt to the customer; the booking stays open if anything is missing. */
export async function finishCheckIn(code: string, input: unknown): Promise<Result> {
  const me = await requireStaff(["owner", "staff"]);
  const b = codeOk(code) ? await loadBooking(code) : null;
  if (!b) return { ok: false, error: "Booking not found." };
  const r = await completeCheckIn(b, me, input);
  if (r.ok) refresh(code);
  return r;
}

export async function finishReturn(code: string, input: unknown): Promise<Result> {
  const me = await requireStaff(["owner", "staff"]);
  const b = codeOk(code) ? await loadBooking(code) : null;
  if (!b) return { ok: false, error: "Booking not found." };
  const r = await completeReturn(b, me, input);
  if (r.ok) refresh(code);
  return r;
}

export async function moneySent(code: string, paymentId: string): Promise<Result> {
  const me = await requireStaff(["owner", "staff"]);
  const b = codeOk(code) ? await loadBooking(code) : null;
  if (!b) return { ok: false, error: "Booking not found." };
  const r = await markMoneySent(b, paymentId, me);
  if (r.ok) refresh(code);
  return r;
}

export async function markNoShow(code: string, why: string): Promise<Result> {
  const me = await requireStaff(["owner"]);
  const c = getMessages().admin.counter;
  if (why.trim().length < 3) return { ok: false, error: c.reasonNeeded };
  const b = codeOk(code) ? await loadBooking(code) : null;
  if (!b || b.status !== "confirmed" || new Date(b.pickupAt) > new Date()) return { ok: false, error: "Only a booking whose pickup time has passed can be a no-show." };
  const { error } = await createAdminClient().rpc("move_booking", { p_booking: b.id, p_to: "no_show", p_by: me.userId, p_reason: why.trim().slice(0, 300) });
  if (error) return { ok: false, error: error.message };
  freeAlertsSoon(b.items.map((i) => i.productId));
  await audit(me.userId, "booking.no_show", code, { reason: why.trim() });
  refresh(code);
  return { ok: true };
}

export async function swapUnit(code: string, itemId: string, unitId: string): Promise<Result> {
  const me = await requireStaff(["owner", "staff"]);
  const b = codeOk(code) ? await loadBooking(code) : null;
  if (!b || !b.items.some((i) => i.id === itemId) || !z.uuid().safeParse(unitId).success) return { ok: false, error: "Booking not found." };
  const { error } = await createAdminClient().rpc("swap_unit", { p_item: itemId, p_unit: unitId, p_by: me.userId });
  if (error) return { ok: false, error: error.message === "unavailable" ? getMessages().admin.extra.noOtherUnit : error.message };
  refresh(code);
  return { ok: true };
}

export async function saveNotes(code: string, notes: string): Promise<Result> {
  await requireStaff(["owner", "staff"]);
  if (!codeOk(code)) return { ok: false, error: "Booking not found." };
  const { error } = await createAdminClient().from("bookings").update({ private_notes: notes.trim().slice(0, 2000) || null }).eq("code", code);
  if (error) return { ok: false, error: error.message };
  refresh(code);
  return { ok: true };
}

const local = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
const colombo = (v: string) => new Date(`${v}:00+05:30`);

/** A pickup can stay on the day it has, but never move to a day that is over. */
const pastPickup = (was: string, now: Date) => colomboDateKey(now) < colomboDateKey(new Date()) && colomboDateKey(now) !== colomboDateKey(new Date(was));

/** New dates and the fee they would cost (shown before saving). */
export async function previewDates(code: string, pickup: string, ret: string): Promise<{ ok: true; fee: string; days: number; clash: string | null } | { ok: false; error: string }> {
  await requireStaff(["owner"]);
  const b = codeOk(code) ? await loadBooking(code) : null;
  if (!b || !local.safeParse(pickup).success || !local.safeParse(ret).success) return { ok: false, error: "Check the dates." };
  const p = colombo(pickup);
  const r = colombo(ret);
  if (r <= p) return { ok: false, error: getMessages().admin.calendar.badDates };
  if (pastPickup(b.pickupAt, p)) return { ok: false, error: getMessages().admin.calendar.pastPickup };
  const price = await priceForDates(b, p, r);
  return { ok: true, fee: formatRs(price.fee), days: price.days, clash: await clashFor(b, p, r) };
}

export async function changeDates(code: string, pickup: string, ret: string, why: string): Promise<Result> {
  const me = await requireStaff(["owner"]);
  const b = codeOk(code) ? await loadBooking(code) : null;
  if (!b || !local.safeParse(pickup).success || !local.safeParse(ret).success) return { ok: false, error: "Check the dates." };
  if (why.trim().length < 3) return { ok: false, error: getMessages().admin.counter.reasonNeeded };
  const p = b.status === "picked_up" ? new Date(b.pickupAt) : colombo(pickup);
  const r = colombo(ret);
  if (r <= p) return { ok: false, error: getMessages().admin.calendar.badDates };
  if (pastPickup(b.pickupAt, p)) return { ok: false, error: getMessages().admin.calendar.pastPickup };
  const price = await applyDates(b, p, r, { userId: me.userId, reason: why.trim().slice(0, 300) });
  if (!price.ok) return { ok: false, error: price.clash !== undefined ? fill(getMessages().admin.calendar.clash, { what: price.clash }) : price.error };
  await audit(me.userId, "booking.change_dates", code, { from: { pickup: b.pickupAt, return: b.returnAt, fee: b.rentalFee }, to: { pickup: p, return: r, fee: price.fee }, reason: why.trim() });
  refresh(code);
  return { ok: true };
}

export async function addDiscount(code: string, amount: number, why: string): Promise<Result> {
  const me = await requireStaff(["owner"]);
  const b = codeOk(code) ? await loadBooking(code) : null;
  if (!b) return { ok: false, error: "Booking not found." };
  if (why.trim().length < 3) return { ok: false, error: getMessages().admin.counter.reasonNeeded };
  const owed = moneyState(b.rentalFee, b.payments).rentalOwed;
  if (!Number.isInteger(amount) || amount <= 0 || amount > owed) return { ok: false, error: `The discount can be up to the rental still owed (${formatRs(owed)}).` };
  const { error } = await createAdminClient()
    .from("bookings")
    .update({ rental_fee: b.rentalFee - amount, discount_amount: b.discount + amount, discount_reason: why.trim().slice(0, 300) })
    .eq("id", b.id)
    .eq("rental_fee", b.rentalFee);
  if (error) return { ok: false, error: error.message };
  await audit(me.userId, "booking.discount", code, { amount, reason: why.trim(), feeBefore: b.rentalFee });
  refresh(code);
  return { ok: true };
}

/** Takes off the discount staff added; a long-rental discount or coupon stays. */
export async function removeDiscount(code: string): Promise<Result> {
  const me = await requireStaff(["owner"]);
  const b = codeOk(code) ? await loadBooking(code) : null;
  if (!b) return { ok: false, error: "Booking not found." };
  const amount = staffDiscount(b);
  if (amount <= 0 || !DISCOUNT_STATUSES.includes(b.status)) return { ok: false, error: "There is no discount to remove." };
  const left = b.discount - amount;
  // Only if nothing changed meanwhile (two taps, or someone else editing).
  const { data, error } = await createAdminClient()
    .from("bookings")
    .update({ rental_fee: b.rentalFee + amount, discount_amount: left, discount_reason: left > 0 ? "Long-rental discount" : null })
    .eq("id", b.id)
    .eq("rental_fee", b.rentalFee)
    .eq("discount_amount", b.discount)
    .select("id");
  if (error || !data?.length) return { ok: false, error: error?.message ?? "This booking just changed. Refresh and try again." };
  await audit(me.userId, "booking.discount_remove", code, { amount, reason: b.discountReason, feeBefore: b.rentalFee });
  refresh(code);
  return { ok: true };
}

export async function decideExtension(code: string, requestId: string, approve: boolean, why: string): Promise<Result> {
  const me = await requireStaff(["owner"]);
  const b = codeOk(code) ? await loadBooking(code) : null;
  if (!b) return { ok: false, error: "Booking not found." };
  const db = createAdminClient();
  const { data: x } = await db.from("extension_requests").select("*").eq("id", requestId).eq("booking_id", b.id).eq("status", "pending").maybeSingle();
  if (!x) return { ok: false, error: "This request was already decided." };
  const now = new Date().toISOString();
  if (!approve) {
    if (why.trim().length < 3) return { ok: false, error: getMessages().admin.counter.reasonNeeded };
    await db.from("extension_requests").update({ status: "declined", decision_reason: why.trim(), decided_by: me.userId, decided_at: now }).eq("id", x.id);
    await audit(me.userId, "extension.decline", code, { request: x.id, reason: why.trim() });
    await sendEmail({ ...customerEmails.extensionDeclined(facts(b), { reason: why.trim() }), template: "extension_declined", to: b.customer.email, bookingId: b.id, customerId: b.customer.id });
    refresh(code);
    return { ok: true };
  }
  const newReturn = new Date(x.new_return_at);
  const price = await applyDates(b, new Date(b.pickupAt), newReturn, { userId: me.userId, reason: "Extension approved" });
  if (!price.ok) return { ok: false, error: price.clash !== undefined ? fill(getMessages().admin.calendar.clash, { what: price.clash }) : price.error };
  await db.from("extension_requests").update({ status: "approved", decided_by: me.userId, decided_at: now }).eq("id", x.id);
  await audit(me.userId, "extension.approve", code, { request: x.id, newReturn, feeBefore: b.rentalFee, feeAfter: price.fee });
  const updated = (await loadBooking(code)) ?? b;
  await sendEmail({
    ...customerEmails.extensionApproved({ ...facts(updated), return: formatDayTime(newReturn) }, { fee: formatRs(price.fee - b.rentalFee) }),
    template: "extension_approved",
    to: b.customer.email,
    bookingId: b.id,
    customerId: b.customer.id,
  });
  refresh(code);
  return { ok: true };
}

export async function resendMessage(code: string, logId: string): Promise<Result> {
  await requireStaff(["owner", "staff"]);
  if (!codeOk(code) || !z.uuid().safeParse(logId).success) return { ok: false, error: "Message not found." };
  const db = createAdminClient();
  const { data: m } = await db.from("message_log").select("id, template, recipient, subject, body, booking_id, customer_id, channel, bookings (code)").eq("id", logId).maybeSingle();
  const bc = m && (Array.isArray(m.bookings) ? m.bookings[0] : m.bookings);
  if (!m || m.channel !== "email" || !m.body || bc?.code !== code) return { ok: false, error: "This message can't be resent." };
  const r = await sendEmail({ template: m.template, to: m.recipient === "(no email)" ? null : m.recipient, subject: m.subject ?? "", text: m.body, bookingId: m.booking_id, customerId: m.customer_id, resendOf: m.id });
  refresh(code);
  return r.ok ? { ok: true } : { ok: false, error: r.error ?? "Not sent." };
}

/** Gear that can still go on this booking, for its own dates. */
export async function gearToAdd(code: string): Promise<AddableResult | null> {
  await requireStaff(["owner", "staff"]);
  const b = codeOk(code) ? await loadBooking(code) : null;
  return b ? addableGear(b) : null;
}

export async function addGear(code: string, productId: string): Promise<{ ok: true; name: string; line: number } | { ok: false; error: string }> {
  const me = await requireStaff(["owner", "staff"]);
  const e = getMessages().admin.addGear.errors;
  const b = codeOk(code) && z.uuid().safeParse(productId).success ? await loadBooking(code) : null;
  if (!b) return { ok: false, error: e.failed };
  const r = await addGearBeforePickup(b, me, productId);
  if (!r.ok) return { ok: false, error: r.error === "past" ? e.past : r.error === "not_ready" ? e.not_ready : r.error === "unavailable" ? e.unavailable : e.failed };
  refresh(code);
  revalidatePath(`/admin/bookings/${code}/pickup`);
  return { ok: true, name: r.name, line: r.line };
}

/** Gear that can take the place of one item, with the new total for each. */
export async function gearToChange(code: string, itemId: string): Promise<ChoicesResult | null> {
  await requireStaff(["owner", "staff"]);
  const b = codeOk(code) ? await loadBooking(code) : null;
  return b ? itemChoices(b, itemId) : null;
}

export async function changeGear(code: string, itemId: string, productId: string, reason: string, expected: number): Promise<{ ok: true; name: string; fee: number } | { ok: false; error: string }> {
  const me = await requireStaff(["owner", "staff"]);
  const e = getMessages().admin.changeItem.errors;
  const why = z.enum(CHANGE_REASONS).safeParse(reason);
  if (!codeOk(code) || !z.uuid().safeParse(itemId).success || !z.uuid().safeParse(productId).success || !why.success || !Number.isInteger(expected)) return { ok: false, error: e.failed };
  const r = await changeItem(code, me, itemId, productId, why.data, expected);
  if (!r.ok) return { ok: false, error: e[r.error] };
  refresh(code);
  revalidatePath(`/admin/bookings/${code}/pickup`);
  return { ok: true, name: r.name, fee: r.fee };
}

export async function removePickupGear(code: string, itemId: string): Promise<Result> {
  const me = await requireStaff(["owner", "staff"]);
  const e = getMessages().admin.counter;
  if (!z.uuid().safeParse(itemId).success) return { ok: false, error: e.extraFailed };
  const b = codeOk(code) ? await loadBooking(code) : null;
  if (!b) return { ok: false, error: "Booking not found." };
  const r = await removePickupItem(b, me, itemId);
  if (!r.ok) return { ok: false, error: r.error === "scanned" ? e.extraScanned : r.error === "not_ready" ? e.extraNotReady : e.extraFailed };
  refresh(code);
  revalidatePath(`/admin/bookings/${code}/pickup`);
  return { ok: true };
}
