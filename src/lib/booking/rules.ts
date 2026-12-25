/**
 * Booking rules from Settings (spec section 7), as plain functions so they can be tested.
 * Money is whole rupees. Times are real instants (Date); the site shows them in Asia/Colombo.
 */

export type AdvanceRule = { percent: number; round_up_to: number };
export type WindowRule = { hours: number; until_hours_before_pickup: number };
export type CancellationTier = { min_hours_before: number; refund_percent: number };

const HOUR = 3_600_000;

/** Advance payment: a share of the rental fee, rounded UP to the next step (e.g. Rs 100). Never more than the fee. */
export function advanceAmount(rentalFee: number, rule: AdvanceRule): number {
  if (rentalFee <= 0) return 0;
  const raw = (rentalFee * rule.percent) / 100;
  const step = Math.max(1, Math.round(rule.round_up_to));
  return Math.min(rentalFee, Math.ceil(raw / step) * step);
}

/**
 * Deadline for a hold or payment: "N hours, or until M hours before pickup if sooner".
 * Never earlier than `now` itself (a deadline already in the past would mean "expired").
 */
export function windowDeadline(now: Date, pickup: Date, rule: WindowRule): Date {
  const a = now.getTime() + rule.hours * HOUR;
  const b = pickup.getTime() - rule.until_hours_before_pickup * HOUR;
  return new Date(Math.max(now.getTime(), Math.min(a, b)));
}

/**
 * When we promise to reply to a new customer's request. The normal hold (e.g. 24 hours) unless it
 * ends while the branch is closed: then 2 hours after it next opens. Never later than the rule's
 * hours before pickup (e.g. 3 hours), and never before now.
 */
export function replyDeadline(now: Date, pickup: Date, rule: WindowRule, nextOpen: (t: Date) => Date | null, isOpen: (t: Date) => boolean): Date {
  const latest = pickup.getTime() - rule.until_hours_before_pickup * HOUR;
  let d = now.getTime() + rule.hours * HOUR;
  if (!isOpen(new Date(d))) {
    const open = nextOpen(new Date(d));
    if (open) d = open.getTime() + 2 * HOUR;
  }
  return new Date(Math.max(now.getTime(), Math.min(d, latest)));
}

/** True when a window would close before it really opens (less than 15 minutes to act). */
export function windowTooShort(now: Date, deadline: Date): boolean {
  return deadline.getTime() - now.getTime() < 15 * 60_000;
}

/** Hours from now until pickup (can be negative). */
export function hoursBefore(now: Date, pickup: Date): number {
  return (pickup.getTime() - now.getTime()) / HOUR;
}

/** The refund rule while the cancellation fee is switched off: everything back. */
export const NO_CANCELLATION_FEE: CancellationTier[] = [{ min_hours_before: 0, refund_percent: 100 }];

/**
 * Share of the advance refunded when the customer cancels, from the tiers in Settings. The exact hour
 * (owner, 26 Dec 2026): everything back needs MORE than its hours (exactly 48 hours is half); a part
 * back counts from the hour itself (exactly 24 hours is still half).
 */
export function customerRefundPercent(tiers: CancellationTier[], hoursBeforePickup: number): number {
  const sorted = [...tiers].sort((a, b) => b.min_hours_before - a.min_hours_before);
  for (const t of sorted) {
    if (hoursBeforePickup > t.min_hours_before || (hoursBeforePickup === t.min_hours_before && (t.refund_percent < 100 || t.min_hours_before === 0))) return t.refund_percent;
  }
  return 0;
}

/** Refund in whole rupees (rounded down, so we never promise more than the rule). */
export function refundAmount(paidAdvance: number, percent: number): number {
  return Math.floor((paidAdvance * percent) / 100);
}

/**
 * Sri Lankan mobile numbers in any common form -> +947XXXXXXXX.
 * Accepts 0767003456, 767003456, 94767003456, +94 76 700 3456, 0094767003456.
 * Other international numbers starting with + are kept (digits only). Returns null if it can't be a phone.
 */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/[^\d]/g, "");
  const plus = trimmed.startsWith("+") || trimmed.startsWith("00");
  const d = trimmed.startsWith("00") ? digits.slice(2) : digits;
  if (/^0?7\d{8}$/.test(d) && !plus) return `+94${d.slice(-9)}`;
  if (/^947\d{8}$/.test(d)) return `+${d}`;
  if (plus && /^[1-9]\d{6,14}$/.test(d) && !d.startsWith("94")) return `+${d}`;
  return null;
}

/** Shows +94767003456 as 076 700 3456; foreign numbers as stored. */
export function displayPhone(e164: string): string {
  const m = /^\+94(7\d)(\d{3})(\d{4})$/.exec(e164);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : e164;
}
