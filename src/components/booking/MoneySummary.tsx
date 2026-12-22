import { getMessages } from "@/i18n";
import { formatRs } from "@/lib/format";
import { fill, plural } from "@/i18n/fill";
import { PriceLines } from "./PriceLines";

/**
 * Rental fee, amount due now, balance and refundable deposit: always separate lines (spec 6).
 * Owner decision (19 Dec 2026): customers pay the rental now by bank transfer or at pickup.
 * - `choosing` (cart, review): no choice made yet, so the rental is shown as "pay now or at pickup".
 * - a booking with nothing due before pickup (advance 0) shows the rental under "At pickup".
 * - no deposit (deposits switched off, 20+ Dec 2026): the deposit line is left out, and so is an
 *   "At pickup" heading with nothing under it.
 */
export function MoneySummary({
  days,
  rentalFee,
  discount,
  advance,
  advancePercent,
  depositTotal,
  paid = 0,
  coupon,
  choosing = false,
  className,
}: {
  days: number;
  rentalFee: number;
  discount: number;
  advance: number;
  advancePercent: number;
  depositTotal: number;
  /** Amount already received before pickup: the "pay now" line then shows what is left. */
  paid?: number;
  /** Coupon taken off the rental (rentalFee is already after it). Never off the deposit. */
  coupon?: { code: string; amount: number } | null;
  /** Before the customer chose when to pay. */
  choosing?: boolean;
  className?: string;
}) {
  const t = getMessages();
  const left = Math.max(0, advance - paid);
  const payLater = !choosing && advance === 0 && paid === 0;
  const nowLabel = advance >= rentalFee ? t.cart.payNowAll : fill(t.cart.payNow, { percent: advancePercent });
  const rentalLines = coupon && coupon.amount > 0
    ? [
        { label: fill(t.cart.rental, { days: plural(t.common.days, days) }), amount: rentalFee + coupon.amount },
        { label: fill(t.cart.coupon, { code: coupon.code }), amount: -coupon.amount, kind: "sub" as const },
        { label: t.cart.rentalAfterCoupon, amount: rentalFee },
      ]
    : [{ label: fill(t.cart.rental, { days: plural(t.common.days, days) }), amount: rentalFee }];
  const deposit = depositTotal > 0 ? [{ label: t.cart.deposit, amount: depositTotal, kind: "sub" as const }] : [];
  const tail = choosing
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
  if (tail.length > 0 && "heading" in tail[tail.length - 1]) tail.pop();
  return (
    <div className={className}>
      <PriceLines lines={[...rentalLines, "divider", ...tail]} />
      {discount > 0 && <p className="mt-2 text-sm text-muted">{t.cart.discount}: {formatRs(discount)} off</p>}
    </div>
  );
}
