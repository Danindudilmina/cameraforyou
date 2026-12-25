import { getMessages } from "@/i18n";
import { formatRs } from "@/lib/format";
import { fill, plural } from "@/i18n/fill";
import type { Breakdown } from "@/lib/booking/breakdown";
import { PriceLines, type PriceLine } from "./PriceLines";

export type MoneyAccount = { paid: number; checking: number; now: number; later: number; laterLabel: string; settled: boolean };

/** `total`: left out when the amount to pay, just below, is the same number (it looked like two charges). */
function breakdownLines(b: Breakdown, total: boolean): PriceLine[] {
  const t = getMessages();
  const lines: PriceLine[] = b.lines.map((l) => ({
    label: l.qty > 1 ? `${l.name} × ${l.qty}` : l.name,
    note: fill(l.qty > 1 ? t.cart.lineSumEach : t.cart.lineSum, { price: formatRs(l.dailyPrice), qty: l.qty, days: plural(t.common.days, l.days) }),
    amount: l.total,
  }));
  if (b.longRental > 0) lines.push({ label: t.cart.discount, amount: -b.longRental });
  if (b.staff > 0) lines.push({ label: t.cart.staffDiscount, amount: -b.staff });
  if (b.coupon && b.coupon.amount > 0) lines.push({ label: fill(t.cart.coupon, { code: b.coupon.code }), amount: -b.coupon.amount });
  if (total && lines.length > 1) lines.push({ label: t.cart.total, amount: b.rentalFee, kind: "total" });
  return lines;
}

/**
 * Rental fee, amount due now, balance and refundable deposit: always separate lines (spec 6).
 * Owner decision (19 Dec 2026): customers pay the rental now by bank transfer or at pickup.
 * - `choosing` (cart, review): no choice made yet, so the rental is shown as "pay now or at pickup".
 * - a booking with nothing due before pickup (advance 0) shows the rental under "At pickup".
 * - no deposit (deposits switched off, 20+ Dec 2026): the deposit line is left out, and so is an
 *   "At pickup" heading with nothing under it.
 * - `breakdown`: each item, the discounts and the total instead of one rental line.
 * - `account` (a placed booking): paid so far, being checked and left to pay, from the payments.
 */
export function MoneySummary({
  days,
  rentalFee,
  discount,
  staffDiscount = 0,
  advance,
  advancePercent,
  depositTotal,
  paid = 0,
  coupon,
  choosing = false,
  breakdown = null,
  account,
  className,
}: {
  days: number;
  rentalFee: number;
  discount: number;
  /** The part of `discount` staff added. */
  staffDiscount?: number;
  advance: number;
  advancePercent: number;
  depositTotal: number;
  /** Amount already received before pickup: the "pay now" line then shows what is left. */
  paid?: number;
  /** Coupon taken off the rental (rentalFee is already after it). Never off the deposit. */
  coupon?: { code: string; amount: number } | null;
  /** Before the customer chose when to pay. */
  choosing?: boolean;
  breakdown?: Breakdown | null;
  account?: MoneyAccount;
  className?: string;
}) {
  const t = getMessages();
  const left = Math.max(0, advance - paid);
  const payLater = !choosing && advance === 0 && paid === 0;
  const nowLabel = advance >= rentalFee ? t.cart.payNowAll : fill(t.cart.payNow, { percent: advancePercent });
  const due = account ? (account.now > 0 ? account.now : account.later) : choosing || payLater ? rentalFee : left;
  const rentalLines: PriceLine[] = breakdown ? breakdownLines(breakdown, due !== rentalFee) : coupon && coupon.amount > 0
    ? [
        { label: fill(t.cart.rental, { days: plural(t.common.days, days) }), amount: rentalFee + coupon.amount },
        { label: fill(t.cart.coupon, { code: coupon.code }), amount: -coupon.amount, kind: "sub" as const },
        { label: t.cart.rentalAfterCoupon, amount: rentalFee },
      ]
    : [{ label: fill(t.cart.rental, { days: plural(t.common.days, days) }), amount: rentalFee }];
  const deposit = depositTotal > 0 ? [{ label: t.cart.deposit, amount: depositTotal, kind: "sub" as const }] : [];
  const tail: (PriceLine | { heading: string } | "divider")[] = account
    ? [
        ...(account.paid > 0 ? [{ label: t.cart.paidSoFar, amount: account.paid }] : []),
        ...(account.checking > 0 ? [{ label: t.cart.beingChecked, amount: account.checking }] : []),
        ...(account.now > 0 ? [{ label: t.cart.payNowAll, amount: account.now, kind: "emphasis" as const }] : []),
        ...(account.later > 0 ? [{ label: account.laterLabel, amount: account.later, kind: account.now > 0 ? ("normal" as const) : ("emphasis" as const) }] : []),
        ...(account.settled ? [{ heading: t.cart.allPaid }] : []),
        ...(depositTotal > 0 ? ["divider" as const, { label: t.cart.deposit, amount: depositTotal }] : []),
      ]
    : choosing
    ? [{ label: t.cart.payNowOrPickup, amount: rentalFee, kind: "emphasis" as const }, { heading: t.cart.atPickup }, ...deposit]
    : payLater
      ? [{ heading: t.cart.atPickup }, { label: t.cart.rentalAtPickup, amount: rentalFee, kind: "emphasis" as const }, ...deposit]
      : [
          paid > 0 ? { label: t.booking.paid, amount: paid } : { label: nowLabel, amount: left, kind: "emphasis" as const },
          { heading: t.cart.atPickup },
          ...(rentalFee - advance > 0 ? [{ label: t.cart.balance, amount: rentalFee - advance, kind: "sub" as const }] : []),
          ...deposit,
        ];
  // A heading at the very end has nothing under it.
  const last = tail.at(-1);
  if (!account && last && last !== "divider" && "heading" in last) tail.pop();
  return (
    <div className={className}>
      <PriceLines lines={[...rentalLines, ...(tail.length && tail[0] !== "divider" ? ["divider" as const] : []), ...tail]} />
      {discount - staffDiscount > 0 && !breakdown && <p className="mt-2 text-sm text-muted">{t.cart.discount}: {formatRs(discount - staffDiscount)} off</p>}
      {staffDiscount > 0 && !breakdown && <p className="mt-2 text-sm text-muted">{t.cart.staffDiscount}: {formatRs(staffDiscount)} off</p>}
    </div>
  );
}
