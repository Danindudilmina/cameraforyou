import { createAdminClient } from "@/lib/supabase/admin";
import { loadBooking, paidAdvance, facts } from "@/lib/booking/service";
import { payhereConfig, readNotification, signatureValid, wholeRupees } from "@/lib/payments/payhere";
import { customerEmails, ownerEmails } from "@/lib/messages/templates";
import { ownerEmail, sendEmail } from "@/lib/messages/send";
import { siteUrl } from "@/lib/booking/token";
import { depositText, formatRs } from "@/lib/format";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";

/*
 * PayHere's server notification. The only thing that can mark a card payment as paid (spec 9):
 * signature, merchant ID, order ID, amount and currency are all checked, and the same
 * notification twice has no extra effect (payments.payhere_payment_id is unique).
 */
const ok = () => new Response("OK", { headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const c = payhereConfig();
  if (!c) return new Response("Not set up", { status: 503 });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const n = readNotification(form);
  const db = createAdminClient();
  const log = (action: string, details: Record<string, unknown>) =>
    db.from("audit_log").insert({ actor_id: null, action, entity: "payments", entity_id: n?.order_id?.slice(0, 40) ?? "unknown", details });
  if (!n || n.merchant_id !== c.merchantId || !signatureValid(c, n)) {
    await log("payhere.rejected", { reason: "bad signature or merchant", payment: n?.payment_id ?? null });
    return new Response("Invalid", { status: 400 });
  }
  const details = { payment: n.payment_id, status: n.status_code, amount: n.payhere_amount, currency: n.payhere_currency, method: n.method };
  const b = /^CFY-[A-Z2-9]{4,6}$/.test(n.order_id) ? await loadBooking(n.order_id) : null;
  if (!b) {
    await log("payhere.unknown_order", details);
    return ok();
  }
  const link = `${siteUrl()}/admin/bookings/${b.code}`;
  const t = getMessages().admin.cardProblems;
  const problem = (text: string, amount: string) =>
    sendEmail({ ...ownerEmails.cardProblem({ ...facts(b), link }, { customer: b.customer.fullName, amount, problem: text }), template: "owner_card_problem", to: ownerEmail(), bookingId: b.id });

  if (n.status_code === "-3") {
    await log("payhere.chargeback", details);
    await problem(t.chargeback, `Rs ${n.payhere_amount}`);
    return ok();
  }
  if (n.status_code !== "2") {
    // Pending, cancelled or failed: nothing is paid. The booking page keeps showing what is owed.
    await log("payhere.not_paid", details);
    return ok();
  }

  const amount = wholeRupees(n.payhere_amount);
  if (n.payhere_currency !== "LKR" || amount === null || amount <= 0) {
    await log("payhere.bad_amount", details);
    return ok();
  }
  const owed = b.advance - paidAdvance(b);
  // Real money arrived: record it first (once), then decide what it means for the booking.
  const { error } = await db.from("payments").insert({
    booking_id: b.id,
    customer_id: b.customer.id,
    kind: "advance",
    method: "payhere",
    amount,
    status: "confirmed",
    payhere_payment_id: n.payment_id,
    reference: n.payment_id,
    note: n.method ? `PayHere ${n.method}` : "PayHere",
  });
  if (error) {
    if (error.code === "23505") return ok(); // already processed
    await log("payhere.record_failed", { ...details, error: error.message });
    return new Response("Try again", { status: 500 });
  }
  await log("payhere.paid", details);
  const money = formatRs(amount);

  if (!["awaiting_payment", "payment_review", "expired"].includes(b.status)) {
    await problem(fill(t.notWaiting, { status: b.status.replace("_", " ") }), money);
    return ok();
  }
  if (amount !== owed) {
    await problem(fill(t.wrongAmount, { owed: formatRs(owed) }), money);
    return ok();
  }
  const moved = await db.rpc("move_booking", { p_booking: b.id, p_to: "confirmed", p_reason: "Paid by card (PayHere)" });
  if (moved.error) {
    await log("payment.unreservable", details);
    await problem(t.unavailable, money);
    return ok();
  }
  await Promise.all([
    sendEmail({
      ...customerEmails.confirmed(facts(b), { paid: money, deposit: depositText(b.depositTotal), balance: formatRs(b.rentalFee - b.advance) }),
      template: "confirmed",
      to: b.customer.email,
      bookingId: b.id,
      customerId: b.customer.id,
    }),
    sendEmail({ ...ownerEmails.cardPaid({ ...facts(b), link }, { customer: b.customer.fullName, amount: money }), template: "owner_card_paid", to: ownerEmail(), bookingId: b.id }),
  ]);
  return ok();
}
