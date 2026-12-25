/**
 * Money at the counter (spec 7 and 11). Pure functions, whole rupees, tested in counter.test.ts.
 *
 * Ledger meaning (payments are never edited; each line is one movement):
 *   advance, balance          rental money from the customer (income)
 *   late_fee, damage_charge   charges (income)
 *   refund                    rental money paid back (reduces income); with method "adjustment" it
 *                             cancels a slip payment that never reached the bank (nothing was sent).
 *                             A real refund that names a payment gives back what was paid too much
 *                             when the booking got shorter; one that names none is for a cancelled booking.
 *   deposit_in, deposit_out   refundable deposit taken and given back (never income)
 * A charge or balance with method "adjustment" was taken out of the deposit, so it lowers the
 * deposit still held instead of being new money from the customer.
 */

export type LedgerLine = { kind: string; method: string; amount: number; status: string; corrects?: string | null };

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

/** Paid too much after the booking got shorter: owed back or already sent, so it no longer pays for the rental. */
export const isOverpaidRefund = (l: LedgerLine) => l.kind === "refund" && l.method !== "adjustment" && l.status !== "rejected" && Boolean(l.corrects);

export function givenBack(lines: LedgerLine[]): number {
  return sum(lines, isOverpaidRefund);
}

/**
 * Payments as people should read them: a slip whose money never came is one line marked notFound,
 * not a "received" line plus a correcting line. The ledger itself keeps both entries.
 */
export function shownPayments<T extends LedgerLine & { id: string }>(lines: T[]): (T & { notFound: boolean })[] {
  const missing = correctedIds(lines);
  return lines
    .filter((l) => !(l.kind === "refund" && l.method === "adjustment"))
    .map((l) => ({ ...l, notFound: ok(l) && missing.has(l.id) }));
}

/** The payments a correcting entry says never reached the bank. */
function correctedIds(lines: LedgerLine[]) {
  return new Set(lines.flatMap((l) => (ok(l) && l.kind === "refund" && l.method === "adjustment" && l.corrects ? [l.corrects] : [])));
}

/**
 * Rental paid by bank transfer that staff can still mark "Money not found": a slip uploaded by the
 * customer, or a transfer made at the pickup counter (with or without a photo of it).
 */
export function bankPayments<T extends LedgerLine & { id: string; slipPath: string | null }>(lines: T[]): T[] {
  const missing = correctedIds(lines);
  return lines.filter((l) => ok(l) && !missing.has(l.id) && ((l.kind === "advance" && l.slipPath) || (l.kind === "balance" && l.method === "bank_transfer")));
}

export function moneyState(rentalFee: number, lines: LedgerLine[]): MoneyState {
  const rentalPaid = sum(lines, (l) => ok(l) && (l.kind === "advance" || l.kind === "balance")) - notReceived(lines) - givenBack(lines);
  const depositIn = sum(lines, (l) => ok(l) && l.kind === "deposit_in");
  const depositOut = sum(lines, (l) => ok(l) && l.kind === "deposit_out");
  const takenFromDeposit = sum(lines, (l) => ok(l) && l.method === "adjustment" && ["balance", "late_fee", "damage_charge"].includes(l.kind));
  const pendingBack = sum(lines, (l) => l.status === "pending" && (l.kind === "refund" || l.kind === "deposit_out"));
  return {
    rentalPaid: Math.max(0, rentalPaid),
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

/** One line of the late price list: up to this many hours late, a fixed amount for the booking, or this many days' price. */
export type LateStep = { up_to_hours: number; by: "rupees" | "days"; amount: number };

/** The owner's list (26 Dec 2026), used until another one is saved in Settings. */
export const DEFAULT_LATE_STEPS: LateStep[] = [
  { up_to_hours: 4, by: "rupees", amount: 500 },
  { up_to_hours: 8, by: "days", amount: 0.5 },
  { up_to_hours: 24, by: "days", amount: 2 },
  { up_to_hours: 36, by: "days", amount: 3 },
];

/** "hourly": the daily price ÷ 24 for each started hour after the grace, for bookings made before the price list. */
export type LateRule = LateStep[] | "hourly" | "off";

/** The late rule saved on the booking when it was made. The switch in Settings turns every late fee off at once. */
export function agreedLateRule(snapshot: unknown, feeOn = true): LateRule {
  if (!feeOn) return "off";
  const steps = (snapshot as { late_steps?: unknown } | null)?.late_steps;
  if (!Array.isArray(steps)) return "hourly";
  return steps.length ? (steps as LateStep[]) : "off";
}

/** What one line costs. `daily`: the day price of everything on the booking. */
export function lateStepPrice(step: LateStep, daily: number): number {
  return Math.round(step.by === "rupees" ? step.amount : step.amount * daily);
}

/**
 * Late fee. Up to the grace hours (Settings) it is free. After that the first line of the list that
 * covers the hours late, counted from the agreed return time. Later than the last line: that line's
 * price plus one more day's price for each started 24 hours.
 */
export function lateFee(agreedReturn: Date, actualReturn: Date, graceHours: number, daily: number, rule: LateRule) {
  const hoursLate = Math.max(0, (actualReturn.getTime() - agreedReturn.getTime()) / 3_600_000);
  const at = (fee: number, how: "in_time" | "off" | "hourly" | "step" | "beyond", upTo = 0) => ({ hoursLate, fee, how, upTo });
  if (hoursLate <= graceHours) return at(0, "in_time");
  if (rule === "off") return at(0, "off");
  if (rule === "hourly") return at(Math.round((Math.ceil(hoursLate - graceHours - 1e-9) * daily) / 24), "hourly");
  const steps = [...rule].sort((a, b) => a.up_to_hours - b.up_to_hours);
  const step = steps.find((s) => hoursLate <= s.up_to_hours + 1e-9);
  if (step) return at(lateStepPrice(step, daily), "step", step.up_to_hours);
  const last = steps[steps.length - 1];
  return at(lateStepPrice(last, daily) + Math.ceil((hoursLate - last.up_to_hours) / 24 - 1e-9) * daily, "beyond", last.up_to_hours);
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

