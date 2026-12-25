"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { depositText, formatDayTime, formatRs } from "@/lib/format";
import { getBookingSettings } from "@/lib/booking/quote";
import { windowDeadline } from "@/lib/booking/rules";
import { bankPayments, isOverpaidRefund, moneyState } from "@/lib/booking/counter";
import { settleOverpaid } from "@/lib/booking/changes";
import { alreadyThere, stableId } from "@/lib/stable-id";
import { cancelAndRefund, facts, loadBooking, slipNeedsStaff, partText, refundIfWeCancel, pendingSlip } from "@/lib/booking/service";
import { sendEmail } from "@/lib/messages/send";
import { customerEmails, refundText } from "@/lib/messages/templates";
import { freeAlertsSoon } from "@/lib/alerts";

/*
 * Owner and staff decisions on bookings. Every action checks the role on the server, records who
 * did it (booking events and the activity log), and emails the customer. A failed email never
 * undoes the decision.
 */

export type Result = { ok: true } | { ok: false; error: string };

const reason = z.string().trim().min(3).max(500);

async function audit(actor: string, action: string, code: string, details: Record<string, unknown> = {}) {
  await createAdminClient().from("audit_log").insert({ actor_id: actor, action, entity: "bookings", entity_id: code, details });
}

function done(code: string): Result {
  revalidatePath("/admin/bookings");
  revalidatePath(`/admin/bookings/${code}`);
  return { ok: true };
}

async function move(id: string, to: string, by: string, why: string | null, deadline?: Date) {
  return createAdminClient().rpc("move_booking", { p_booking: id, p_to: to, p_by: by, p_reason: why, p_deadline: deadline?.toISOString() ?? null });
}

/** ID is fine: the customer is verified and the booking moves to "pay the advance". */
export async function approveId(code: string): Promise<Result> {
  const me = await requireStaff(["owner"]);
  const b = await loadBooking(code);
  if (!b || b.status !== "awaiting_review") return { ok: false, error: "This booking is no longer waiting for approval." };
  const db = createAdminClient();
  const now = new Date();
  await db
    .from("identity_documents")
    .update({ status: "verified", reviewed_by: me.userId, reviewed_at: now.toISOString() })
    .eq("customer_id", b.customer.id)
    .eq("status", "pending");
  await db.from("customers").update({ verification: "verified", verified_at: now.toISOString() }).eq("id", b.customer.id);

  const settings = await getBookingSettings();
  const deadline = windowDeadline(now, new Date(b.pickupAt), settings.paymentWindow);
  const { error } = await move(b.id, "awaiting_payment", me.userId, "ID checked", deadline);
  if (error) return { ok: false, error: error.message === "unavailable" ? "The gear is no longer free (the hold ran out and someone else booked it). Offer other gear on WhatsApp." : error.message };
  await audit(me.userId, "id.approve", code, { customer: b.customer.id });
  await sendEmail({
    ...customerEmails.approved(facts(b), { deadline: formatDayTime(deadline), advance: formatRs(b.advance), part: partText(b) }),
    template: "approved",
    to: b.customer.email,
    bookingId: b.id,
    customerId: b.customer.id,
  });
  return done(code);
}

/** Not approved. If the ID itself is the problem, the customer must send a new one next time. */
export async function rejectBooking(code: string, why: string, idProblem: boolean): Promise<Result> {
  const me = await requireStaff(["owner"]);
  const r = reason.safeParse(why);
  if (!r.success) return { ok: false, error: "Write a short, polite reason for the customer." };
  const b = await loadBooking(code);
  if (!b || b.status !== "awaiting_review") return { ok: false, error: "This booking is no longer waiting for a decision." };
  const { error } = await move(b.id, "rejected", me.userId, r.data);
  if (error) return { ok: false, error: error.message };
  freeAlertsSoon(b.items.map((i) => i.productId));
  if (idProblem) {
    const db = createAdminClient();
    await db
      .from("identity_documents")
      .update({ status: "rejected", reviewed_by: me.userId, reviewed_at: new Date().toISOString(), review_note: r.data })
      .eq("customer_id", b.customer.id)
      .eq("status", "pending");
    await db.from("customers").update({ verification: "rejected" }).eq("id", b.customer.id);
  }
  await audit(me.userId, "booking.reject", code, { reason: r.data, idProblem });
  await sendEmail({ ...customerEmails.rejected(facts(b), { reason: r.data }), template: "rejected", to: b.customer.email, bookingId: b.id, customerId: b.customer.id });
  return done(code);
}

/**
 * Only for a slip whose gear could not be reserved, or that came after the booking had ended: record
 * the money and try to book again. If the gear is still taken, an ended booking owes the money back.
 */
export async function approveSlip(code: string): Promise<Result> {
  const me = await requireStaff(["owner", "staff"]);
  const b = await loadBooking(code);
  const slip = b && pendingSlip(b);
  if (!b || !slipNeedsStaff(b.status) || !slip) return { ok: false, error: "There is no slip waiting on this booking." };
  const db = createAdminClient();
  const { error: pe } = await db.from("payments").update({ status: "confirmed", reviewed_by: me.userId, reviewed_at: new Date().toISOString() }).eq("id", slip.id).eq("status", "pending");
  if (pe) return { ok: false, error: pe.message };
  const begun = b.status !== "payment_review" && new Date(b.pickupAt) <= new Date();
  const { error } = begun ? { error: true } : await move(b.id, "confirmed", me.userId, "Advance received");
  if (error) {
    // Money is in but the gear could not be reserved again: never lose the payment silently.
    await audit(me.userId, "payment.unreservable", code, { payment: slip.id });
    if (b.status !== "payment_review") {
      const { error: re } = await db.from("payments").insert({
        id: stableId(b.id, "refund", "ended", slip.id),
        booking_id: b.id,
        customer_id: b.customer.id,
        kind: "refund",
        method: "bank_transfer",
        amount: slip.amount,
        status: "pending",
        reference: b.code,
        note: "Paid after the booking had ended, and the gear was taken",
        recorded_by: me.userId,
      });
      if (re && !alreadyThere(re)) return { ok: false, error: re.message };
      revalidatePath(`/admin/bookings/${code}`);
      return { ok: false, error: `${begun ? "The pickup time has passed" : "The gear is no longer free"}, so this can't be booked. ${formatRs(slip.amount)} is now waiting to be sent back (see Money on this page). To rent other gear, make a new booking.` };
    }
    return { ok: false, error: "Payment recorded, but the gear is no longer free. Refund the advance or offer other gear, then cancel the booking." };
  }
  await audit(me.userId, "payment.approve", code, { payment: slip.id, amount: slip.amount });
  await sendEmail({
    ...customerEmails.confirmed(facts(b), { paid: formatRs(slip.amount), deposit: depositText(b.depositTotal), balance: formatRs(b.rentalFee - b.advance) }),
    template: "confirmed",
    to: b.customer.email,
    bookingId: b.id,
    customerId: b.customer.id,
  });
  return done(code);
}

/**
 * The money never came (optional: nobody has to check slips). A booked booking stays booked and the
 * rental is owed again, through a correcting entry; the slip entry itself is never edited. On a
 * cancelled booking the refund still waiting to be sent is dropped too.
 */
export async function rejectSlip(code: string, paymentId: string, why: string): Promise<Result> {
  const me = await requireStaff(["owner", "staff"]);
  const r = reason.safeParse(why);
  if (!r.success) return { ok: false, error: "Write a short reason for the customer." };
  const b = await loadBooking(code);
  const db = createAdminClient();
  const reviewed = { status: "rejected", reviewed_by: me.userId, reviewed_at: new Date().toISOString() };
  // A slip the customer uploaded, or a transfer made at the pickup counter.
  const paid = b && bankPayments(b.payments).find((p) => p.id === paymentId);
  if (b && paid && ["confirmed", "picked_up", "returned", "cancelled"].includes(b.status)) {
    const refunds = b.payments.filter((p) => p.kind === "refund" && p.status === "pending");
    if (b.status === "cancelled" && !refunds.length) return { ok: false, error: "There is no refund waiting on this booking." };
    const entry = { kind: "refund", method: "adjustment", amount: paid.amount, status: "confirmed" };
    const { error } = await db.from("payments").insert({
      ...entry,
      booking_id: b.id,
      customer_id: b.customer.id,
      reference: b.code,
      corrects_payment_id: paid.id,
      note: `Money not found in the bank: ${r.data}`,
      recorded_by: me.userId,
    });
    if (error) return { ok: false, error: error.message };
    if (b.status === "cancelled") {
      const { error: re } = await db.from("payments").update(reviewed).in("id", refunds.map((p) => p.id)).eq("status", "pending");
      if (re) return { ok: false, error: re.message };
    }
    // Nothing was paid too much if the money never came.
    else await settleOverpaid(code, me.userId);
    await audit(me.userId, "payment.reject", code, { payment: paid.id, reason: r.data, booking: `stays ${b.status}` });
    if (b.status !== "cancelled") {
      await sendEmail({
        ...customerEmails.slipNotMatched(facts(b), { reason: r.data, balance: formatRs(moneyState(b.rentalFee, [...b.payments.filter((p) => !(p.status === "pending" && isOverpaidRefund(p))), entry]).rentalOwed) }),
        template: "slip_not_matched",
        to: b.customer.email,
        bookingId: b.id,
        customerId: b.customer.id,
      });
    }
    return done(code);
  }
  const slip = b && pendingSlip(b);
  if (!b || !slipNeedsStaff(b.status) || !slip) return { ok: false, error: "There is no slip payment on this booking." };
  await db.from("payments").update(reviewed).eq("id", slip.id).eq("status", "pending");
  if (b.status !== "payment_review") {
    // The booking had ended already: nothing to reopen, and nothing to send back.
    await audit(me.userId, "payment.reject", code, { payment: slip.id, reason: r.data, booking: `stays ${b.status}` });
    return done(code);
  }
  const settings = await getBookingSettings();
  const deadline = windowDeadline(new Date(), new Date(b.pickupAt), settings.paymentWindow);
  const { error } = await move(b.id, "awaiting_payment", me.userId, r.data, deadline);
  if (error) return { ok: false, error: error.message };
  await audit(me.userId, "payment.reject", code, { payment: slip.id, reason: r.data });
  await sendEmail({
    ...customerEmails.slipRejected(facts(b), { reason: r.data, deadline: formatDayTime(deadline) }),
    template: "slip_rejected",
    to: b.customer.email,
    bookingId: b.id,
    customerId: b.customer.id,
  });
  return done(code);
}

/** Cancelled by us: the share set in Settings (cancellation by us) is owed back. */
export async function cancelByUs(code: string, why: string): Promise<Result> {
  const me = await requireStaff(["owner"]);
  const r = reason.safeParse(why);
  if (!r.success) return { ok: false, error: "Write a short reason for the customer." };
  const b = await loadBooking(code);
  if (!b || !["awaiting_review", "awaiting_payment", "payment_review", "confirmed"].includes(b.status)) return { ok: false, error: "This booking can't be cancelled now." };
  const { paid, percent, amount } = refundIfWeCancel(b, await getBookingSettings());
  const note = percent === 100 ? "Cancelled by us: full refund" : `Cancelled by us: ${percent}% of ${formatRs(paid)}`;
  const { error, first } = await cancelAndRefund(b, { userId: me.userId, reason: r.data }, { amount, note, recordedBy: me.userId });
  if (error) return { ok: false, error };
  if (!first) return done(code);
  await audit(me.userId, "booking.cancel_by_us", code, { reason: r.data, refund: amount });
  await sendEmail({
    ...customerEmails.cancelled(facts(b), { refund: amount, refundText: `${/[.!?]$/.test(r.data) ? r.data : `${r.data}.`} ${refundText(amount ? formatRs(amount) : null)}` }),
    template: "cancelled",
    to: b.customer.email,
    bookingId: b.id,
    customerId: b.customer.id,
  });
  return done(code);
}
