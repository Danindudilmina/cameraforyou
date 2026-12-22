"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { depositText, formatDayTime, formatRs } from "@/lib/format";
import { getBookingSettings } from "@/lib/booking/quote";
import { windowDeadline } from "@/lib/booking/rules";
import { facts, loadBooking, paidAdvance, pendingSlip } from "@/lib/booking/service";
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
  if (!b || b.status !== "awaiting_review") return { ok: false, error: "This booking is no longer waiting for an ID check." };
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
    ...customerEmails.approved(facts(b), { deadline: formatDayTime(deadline), advance: formatRs(b.advance) }),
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

/** The money arrived: the advance is recorded and the booking is confirmed. */
export async function approveSlip(code: string): Promise<Result> {
  const me = await requireStaff(["owner", "staff"]);
  const b = await loadBooking(code);
  const slip = b && pendingSlip(b);
  if (!b || !["payment_review", "confirmed"].includes(b.status) || !slip) return { ok: false, error: "There is no slip waiting on this booking." };
  const db = createAdminClient();
  const { error: pe } = await db.from("payments").update({ status: "confirmed", reviewed_by: me.userId, reviewed_at: new Date().toISOString() }).eq("id", slip.id).eq("status", "pending");
  if (pe) return { ok: false, error: pe.message };
  // Booked straight away on upload (owner, 20 Dec 2026): then only the money is confirmed here.
  const { error } = b.status === "confirmed" ? { error: null } : await move(b.id, "confirmed", me.userId, "Advance received");
  if (error) {
    // Money is in but the gear could not be reserved again: never lose the payment silently.
    await audit(me.userId, "payment.unreservable", code, { payment: slip.id });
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

/** The money did not arrive: the slip is rejected and the customer gets a new deadline. */
export async function rejectSlip(code: string, why: string): Promise<Result> {
  const me = await requireStaff(["owner", "staff"]);
  const r = reason.safeParse(why);
  if (!r.success) return { ok: false, error: "Write a short reason for the customer." };
  const b = await loadBooking(code);
  const slip = b && pendingSlip(b);
  if (!b || !["payment_review", "confirmed"].includes(b.status) || !slip) return { ok: false, error: "There is no slip waiting on this booking." };
  const db = createAdminClient();
  await db.from("payments").update({ status: "rejected", reviewed_by: me.userId, reviewed_at: new Date().toISOString() }).eq("id", slip.id).eq("status", "pending");
  if (b.status === "confirmed") {
    // Already booked on upload: the booking stays, and the whole rental is due at pickup instead.
    await audit(me.userId, "payment.reject", code, { payment: slip.id, reason: r.data, booking: "stays confirmed" });
    await sendEmail({
      ...customerEmails.slipNotMatched(facts(b), { reason: r.data, balance: formatRs(b.rentalFee) }),
      template: "slip_not_matched",
      to: b.customer.email,
      bookingId: b.id,
      customerId: b.customer.id,
    });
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

/** Cancelled by us: everything paid is owed back (Settings: cancellation by us). */
export async function cancelByUs(code: string, why: string): Promise<Result> {
  const me = await requireStaff(["owner"]);
  const r = reason.safeParse(why);
  if (!r.success) return { ok: false, error: "Write a short reason for the customer." };
  const b = await loadBooking(code);
  if (!b || !["awaiting_review", "awaiting_payment", "payment_review", "confirmed"].includes(b.status)) return { ok: false, error: "This booking can't be cancelled now." };
  const { error } = await move(b.id, "cancelled", me.userId, r.data);
  if (error) return { ok: false, error: error.message };
  freeAlertsSoon(b.items.map((i) => i.productId));
  const paid = paidAdvance(b);
  if (paid > 0) {
    await createAdminClient().from("payments").insert({
      booking_id: b.id,
      customer_id: b.customer.id,
      kind: "refund",
      method: "bank_transfer",
      amount: paid,
      status: "pending",
      reference: b.code,
      note: "Cancelled by us: full refund",
      recorded_by: me.userId,
    });
  }
  await audit(me.userId, "booking.cancel_by_us", code, { reason: r.data, refund: paid });
  await sendEmail({
    ...customerEmails.cancelled(facts(b), { refund: paid, refundText: `${r.data} ${refundText(paid ? formatRs(paid) : null)}` }),
    template: "cancelled",
    to: b.customer.email,
    bookingId: b.id,
    customerId: b.customer.id,
  });
  return done(code);
}
