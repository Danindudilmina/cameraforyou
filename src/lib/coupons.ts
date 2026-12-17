/**
 * Coupons (spec 12). One per booking. Takes money off the rental fee only, never the deposit.
 * Pure functions in whole rupees, tested in coupons.test.ts.
 */

export type Coupon = {
  id: string;
  code: string;
  kind: "percent" | "amount";
  value: number;
  validFrom: string | null;
  validTo: string | null;
  maxUses: number | null;
  minSpend: number;
  active: boolean;
  /** May be added on top of the long-rental discount. Off: the customer gets whichever saves more. */
  canCombine: boolean;
};

export type CouponCheck = { ok: true; amount: number } | { ok: false; reason: "inactive" | "notYet" | "expired" | "usedUp" | "minSpend" };

/** Codes are typed loosely: spaces, dashes and case don't matter. Codes are letters and numbers. */
export function cleanCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 30);
}

export const CODE_PATTERN = /^[A-Z0-9]{3,30}$/;

/**
 * Whether the coupon works on this rental fee and how many rupees it takes off. The fee is after
 * the long-rental discount for a coupon that can combine, otherwise the full price. Percent rounds down; an amount is never more than the fee.
 */
export function checkCoupon(c: Coupon, rentalFee: number, usedBy: number, now: Date): CouponCheck {
  if (!c.active) return { ok: false, reason: "inactive" };
  if (c.validFrom && new Date(c.validFrom) > now) return { ok: false, reason: "notYet" };
  if (c.validTo && new Date(c.validTo) < now) return { ok: false, reason: "expired" };
  if (c.maxUses !== null && usedBy >= c.maxUses) return { ok: false, reason: "usedUp" };
  if (rentalFee < c.minSpend) return { ok: false, reason: "minSpend" };
  const amount = c.kind === "percent" ? Math.floor((rentalFee * Math.min(100, c.value)) / 100) : Math.min(c.value, rentalFee);
  return { ok: true, amount: Math.max(0, amount) };
}

/** Last moment of a Colombo calendar day (for "valid until 31 Dec"). */
export function endOfColomboDay(dateKey: string): string {
  return new Date(`${dateKey}T23:59:59+05:30`).toISOString();
}

export type CouponChoice =
  | { use: "coupon"; amount: number; dropLongRental: boolean }
  | { use: "longRental" }
  | { use: "none"; reason: Extract<CouponCheck, { ok: false }>["reason"] };

/**
 * Coupon or long-rental discount. A coupon that can combine comes off after the long-rental
 * discount. One that can't is worked out on the full price, and the customer gets whichever of
 * the two is cheaper (the long-rental discount when they are equal).
 */
export function chooseDiscount(c: Coupon, fullPrice: number, afterLongRental: number, usedBy: number, now: Date): CouponChoice {
  if (c.canCombine || afterLongRental >= fullPrice) {
    const check = checkCoupon(c, afterLongRental, usedBy, now);
    return check.ok ? { use: "coupon", amount: check.amount, dropLongRental: false } : { use: "none", reason: check.reason };
  }
  const check = checkCoupon(c, fullPrice, usedBy, now);
  if (!check.ok) return { use: "none", reason: check.reason };
  return fullPrice - check.amount < afterLongRental ? { use: "coupon", amount: check.amount, dropLongRental: true } : { use: "longRental" };
}
