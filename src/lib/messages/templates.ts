import "server-only";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";

const e = () => getMessages().emails;

export type BookingFacts = {
  code: string;
  name: string;
  items: string; // one line per item
  pickup: string;
  return: string;
  place: string;
  link: string;
};

export function summary(b: BookingFacts): string {
  return fill(e().summary, { items: b.items, pickup: b.pickup, return: b.return, place: b.place });
}

type Vars = Record<string, string | number>;

function build(t: { subject: string; body: string }, b: BookingFacts, vars: Vars = {}) {
  const all = { ...b, summary: summary(b), ...vars };
  return { subject: fill(t.subject, all), text: fill(t.body, all), vars: all };
}

export const customerEmails = {
  requestReceived: (b: BookingFacts, v: { deadline: string }) => build(e().requestReceived, b, v),
  approved: (b: BookingFacts, v: { deadline: string; advance: string; part: string }) => build(e().approved, b, v),
  awaitingPayment: (b: BookingFacts, v: { deadline: string; advance: string; part: string }) => build(e().awaitingPayment, b, v),
  confirmed: (b: BookingFacts, v: { paid: string; deposit: string; balance: string }) => build(e().confirmed, b, v),
  reserved: (b: BookingFacts, v: { deposit: string; balance: string }) => build(e().reserved, b, v),
  slipRejected: (b: BookingFacts, v: { reason: string; deadline: string }) => build(e().slipRejected, b, v),
  slipReceived: (b: BookingFacts, v: { paid: string; deposit: string; balance: string }) => build(e().slipReceived, b, v),
  slipNotMatched: (b: BookingFacts, v: { reason: string; balance: string }) => build(e().slipNotMatched, b, v),
  rejected: (b: BookingFacts, v: { reason: string }) => build(e().rejected, b, v),
  cancelled: (b: BookingFacts, v: { refund: number; refundText: string }) => build(e().cancelled, b, { refund: v.refundText }),
  pickedUp: (b: BookingFacts, v: { deposit: string }) => build(e().pickedUp, b, v),
  itemsBack: (b: BookingFacts, v: { received: string; deposit: string }) => build(e().itemsBack, b, v),
  partReturn: (b: BookingFacts, v: { received: string; missing: string }) => build(e().partReturn, b, v),
  returned: (b: BookingFacts, v: { settlement: string; deposit: string; reviewLine: string; reviewWa: string }) => build(e().returned, b, v),
  depositSent: (b: BookingFacts, v: { amount: string; method: string; reviewLine: string; reviewWa: string }) => build(e().depositSent, b, v),
  refundSent: (b: BookingFacts, v: { amount: string; method: string }) => build(e().refundSent, b, v),
  pickupTomorrow: (b: BookingFacts, v: { deposit: string; balance: string }) => build(e().pickupTomorrow, b, v),
  returnSoon: (b: BookingFacts) => build(e().returnSoon, b),
  overdue: (b: BookingFacts, v: { late: string }) => build(e().overdue, b, v),
  extensionApproved: (b: BookingFacts, v: { fee: string }) => build(e().extensionApproved, b, v),
  extensionDeclined: (b: BookingFacts, v: { reason: string }) => build(e().extensionDeclined, b, v),
};

export const ownerEmails = {
  newRequest: (b: BookingFacts, v: { customer: string; phone: string; rental: string; deadline: string }) => build(e().owner.newRequest, b, v),
  newBooking: (b: BookingFacts, v: { customer: string; phone: string; advance: string; part: string; deadline: string }) => build(e().owner.newBooking, b, v),
  newBookingPayLater: (b: BookingFacts, v: { customer: string; phone: string; rental: string; deposit: string }) => build(e().owner.newBookingPayLater, b, v),
  slipUploaded: (b: BookingFacts, v: { customer: string; amount: string }) => build(e().owner.slipUploaded, b, v),
  slipToCheck: (b: BookingFacts, v: { customer: string; amount: string }) => build(e().owner.slipToCheck, b, v),
  cancelled: (b: BookingFacts, v: { customer: string; refund: string }) => build(e().owner.cancelled, b, v),
  overdue: (b: BookingFacts, v: { customer: string; phone: string }) => build(e().owner.overdue, b, v),
  lostBooked: (b: BookingFacts, v: { customer: string; phone: string; item: string; unit: string; when: string }) => build(e().owner.lostBooked, b, v),
  nextAffected: (b: BookingFacts, v: { customer: string; next: string }) => build(e().owner.nextAffected, b, v),
  extensionRequest: (b: BookingFacts, v: { customer: string; until: string; days: number; fee: string }) => build(e().owner.extensionRequest, b, v),
  cardPaid: (b: BookingFacts, v: { customer: string; amount: string }) => build(e().owner.cardPaid, b, v),
  cardProblem: (b: BookingFacts, v: { customer: string; amount: string; problem: string }) => build(e().owner.cardProblem, b, v),
};

/** To the owner when a unit reported lost or stolen is scanned (not about one booking). */
export function lostScannedEmail(v: { unit: string; item: string; lostOn: string; staff: string; when: string; reason: string; link: string }) {
  const t = e().owner.lostScanned;
  return { subject: fill(t.subject, v), text: fill(t.body, v), vars: v };
}

export function refundText(amount: string | null): string {
  return amount ? fill(e().refundLine, { amount }) : e().noRefundLine;
}

/**
 * One polite line asking for a review, added to the message that closes a booking (deposit sent
 * back or settled). Only while Reviews is switched on; the same words for every customer, no reward.
 */
export function reviewInvite(b: BookingFacts, on: boolean): { reviewLine: string; reviewWa: string } {
  if (!on) return { reviewLine: "", reviewWa: "" };
  const t = e().reviewInvite;
  return { reviewLine: fill(t.email, { link: b.link }), reviewWa: fill(t.whatsapp, { link: b.link }) };
}
