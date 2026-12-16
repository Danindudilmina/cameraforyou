import { getMessages } from "@/i18n";
import { formatRs } from "@/lib/format";
import { fill, plural } from "@/i18n/fill";
import { PriceLines } from "./PriceLines";

/**
 * Rental fee, amount due now, balance and refundable deposit: always separate lines (spec 6).
 * The amount due now is the largest number.
 */
export function MoneySummary({
  days,
  rentalFee,
  discount,
  advance,
  advancePercent,
  depositTotal,
  paid = 0,
  className,
}: {
  days: number;
  rentalFee: number;
  discount: number;
  advance: number;
  advancePercent: number;
  depositTotal: number;
  /** Advance already received: the "pay now" line then shows what is left. */
  paid?: number;
  className?: string;
}) {
  const t = getMessages();
  const left = Math.max(0, advance - paid);
  return (
    <div className={className}>
      <PriceLines
        lines={[
          { label: fill(t.cart.rental, { days: plural(t.common.days, days) }), amount: rentalFee },
          "divider",
          paid > 0
            ? { label: t.booking.paid, amount: paid }
            : { label: fill(t.cart.payNow, { percent: advancePercent }), amount: left, kind: "emphasis" },
          { heading: t.cart.atPickup },
          { label: t.cart.balance, amount: rentalFee - advance, kind: "sub" },
          { label: t.cart.deposit, amount: depositTotal, kind: "sub" },
        ]}
      />
      {discount > 0 && <p className="mt-2 text-sm text-muted">{t.cart.discount}: {formatRs(discount)} off</p>}
    </div>
  );
}
