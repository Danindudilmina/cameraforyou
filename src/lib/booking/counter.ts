/**
 * Money at the counter (spec 7 and 11). Pure functions, whole rupees, tested in counter.test.ts.
 *
 * Ledger meaning (payments are never edited; each line is one movement):
 *   advance, balance          rental money from the customer (income)
 *   late_fee, damage_charge   charges (income)
 *   refund                    rental money paid back (reduces income); with method "adjustment" it
 *                             cancels a slip payment that never reached the bank (nothing was sent)
 *   deposit_in, deposit_out   refundable deposit taken and given back (never income)
 * A charge or balance with method "adjustment" was taken out of the deposit, so it lowers the
 * deposit still held instead of being new money from the customer.
 */
import { rentalPrice, type DiscountTier } from "@/lib/pricing";

export type LedgerLine = { kind: string; method: string; amount: number; status: string };

const sum = (lines: LedgerLine[], pred: (l: LedgerLine) => boolean) => lines.filter(pred).reduce((n, l) => n + l.amount, 0);
const ok = (l: LedgerLine) => l.status === "confirmed";

export type MoneyState = {
  /** Rental money received (advance + balance, including any taken from the deposit). */
  rentalPaid: number;
  /** Rental money still owed by the customer (rental fee minus what was paid; never below 0). */
  rentalOwed: number;
  /** Deposit taken minus deposit given back minus charges taken out of it. */
  depositHeld: number;
  /** Refunds and deposits recorded as owed but not sent yet. */
  owedBack: number;
};

/** Slip money that turned out not to be in the bank: a correcting entry, so it no longer counts as paid. */
export function notReceived(lines: LedgerLine[]): number {
  return sum(lines, (l) => ok(l) && l.kind === "refund" && l.method === "adjustment");
}

/**
 * Payments as people should read them: a slip whose money never came is one line marked notFound,
 * not a "received" line plus a correcting line. The ledger itself keeps both entries.
 */
export function shownPayments<T extends LedgerLine & { slipPath: string | null }>(lines: T[]): (T & { notFound: boolean })[] {
  const missing = notReceived(lines) > 0;
  return lines
    .filter((l) => !(l.kind === "refund" && l.method === "adjustment"))
    .map((l) => ({ ...l, notFound: missing && ok(l) && l.kind === "advance" && Boolean(l.slipPath) }));
}

export function moneyState(rentalFee: number, lines: LedgerLine[]): MoneyState {
  const rentalPaid = sum(lines, (l) => ok(l) && (l.kind === "advance" || l.kind === "balance")) - notReceived(lines);
  const depositIn = sum(lines, (l) => ok(l) && l.kind === "deposit_in");
  const depositOut = sum(lines, (l) => ok(l) && l.kind === "deposit_out");
  const takenFromDeposit = sum(lines, (l) => ok(l) && l.method === "adjustment" && ["balance", "late_fee", "damage_charge"].includes(l.kind));
  const pendingBack = sum(lines, (l) => l.status === "pending" && (l.kind === "refund" || l.kind === "deposit_out"));
  return {
    rentalPaid,
    rentalOwed: Math.max(0, rentalFee - rentalPaid),
    depositHeld: depositIn - depositOut - takenFromDeposit,
    owedBack: pendingBack,
  };
}

/** Rental still to pay, for the customer's list: 0 = paid. Null while a slip is being checked, when neither is true yet. */
export function leftToPay(rentalFee: number, lines: LedgerLine[]): number | null {
  const owed = moneyState(rentalFee, lines).rentalOwed;
  return owed > 0 && lines.some((l) => l.status === "pending" && (l.kind === "advance" || l.kind === "balance")) ? null : owed;
}

/**
 * Late fee: one extra day at the normal daily rate for each started 24 hours late, counted after
 * the grace period (Settings: late grace hours, late return). Returned within the grace: no fee.
 */
export function lateFee(agreedReturn: Date, actualReturn: Date, graceHours: number, dailyTotal: number, perStartedHours = 24) {
  const hoursLate = Math.max(0, (actualReturn.getTime() - agreedReturn.getTime()) / 3_600_000);
  if (hoursLate <= graceHours) return { hoursLate, days: 0, fee: 0 };
  const days = Math.ceil((hoursLate - graceHours) / perStartedHours - 1e-9);
  return { hoursLate, days, fee: days * dailyTotal };
}

export type Charge = { kind: "balance" | "late_fee" | "damage_charge"; amount: number; note: string };
export type Entry = { kind: Charge["kind"] | "deposit_out"; method: "adjustment" | "cash" | "bank_transfer"; amount: number; note: string };

/**
 * Settles the deposit at return: charges are taken out of the deposit first; whatever the deposit
 * does not cover is paid by the customer (method `payMethod`). The rest of the deposit goes back.
 */
export function settleDeposit(held: number, charges: Charge[], backMethod: "cash" | "bank_transfer", payMethod: "cash" | "bank_transfer" = "cash") {
  let left = Math.max(0, held);
  const entries: Entry[] = [];
  let customerPays = 0;
  for (const c of charges) {
    if (c.amount <= 0) continue;
    const fromDeposit = Math.min(left, c.amount);
    left -= fromDeposit;
    if (fromDeposit > 0) entries.push({ kind: c.kind, method: "adjustment", amount: fromDeposit, note: `${c.note} (from deposit)` });
    const rest = c.amount - fromDeposit;
    if (rest > 0) {
      customerPays += rest;
      entries.push({ kind: c.kind, method: payMethod, amount: rest, note: c.note });
    }
  }
  if (left > 0) entries.push({ kind: "deposit_out", method: backMethod, amount: left, note: "Deposit back" });
  return { entries, depositBack: left, customerPays, charged: charges.reduce((n, c) => n + Math.max(0, c.amount), 0) };
}

/**
 * New rental fee for new dates, with the prices and discounts frozen on the booking. Each item is
 * priced on its own (as at checkout) and added up.
 */
export function feeForDays(dailyPrices: number[], days: number, tiers: readonly DiscountTier[]): number {
  return dailyPrices.reduce((n, p) => n + rentalPrice(p, days, tiers).total, 0);
}
