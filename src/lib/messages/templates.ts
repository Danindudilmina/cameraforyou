import "server-only";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";

const e = () => getMessages().emails;

export function loginCodeEmail(code: string) {
  return { subject: fill(e().loginCode.subject, { code }), text: fill(e().loginCode.body, { code }) };
}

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
  return { subject: fill(t.subject, all), text: fill(t.body, all) };
}

export const customerEmails = {
  requestReceived: (b: BookingFacts, v: { deadline: string }) => build(e().requestReceived, b, v),
  approved: (b: BookingFacts, v: { deadline: string; advance: string }) => build(e().approved, b, v),
  awaitingPayment: (b: BookingFacts, v: { deadline: string; advance: string }) => build(e().awaitingPayment, b, v),
  confirmed: (b: BookingFacts, v: { paid: string; deposit: string; balance: string }) => build(e().confirmed, b, v),
  slipRejected: (b: BookingFacts, v: { reason: string; deadline: string }) => build(e().slipRejected, b, v),
  rejected: (b: BookingFacts, v: { reason: string }) => build(e().rejected, b, v),
  cancelled: (b: BookingFacts, v: { refund: number; refundText: string }) => build(e().cancelled, b, { refund: v.refundText }),
};

export const ownerEmails = {
  newRequest: (b: BookingFacts, v: { customer: string; phone: string; rental: string; deadline: string }) => build(e().owner.newRequest, b, v),
  newBooking: (b: BookingFacts, v: { customer: string; phone: string; advance: string; deadline: string }) => build(e().owner.newBooking, b, v),
  slipUploaded: (b: BookingFacts, v: { customer: string; amount: string }) => build(e().owner.slipUploaded, b, v),
  cancelled: (b: BookingFacts, v: { customer: string; refund: string }) => build(e().owner.cancelled, b, v),
};

export function refundText(amount: string | null): string {
  return amount ? fill(e().refundLine, { amount }) : e().noRefundLine;
}
