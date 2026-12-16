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
};

export type CouponCheck = { ok: true; amount: number } | { ok: false; reason: "inactive" | "notYet" | "expired" | "usedUp" | "minSpend" };

/** Codes are typed loosely: spaces, dashes and case don't matter. Codes are letters and numbers. */
export function cleanCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 30);
}

export const CODE_PATTERN = /^[A-Z0-9]{3,30}$/;

/**
 * Whether the coupon works on this rental fee (already after the long-rental discount) and how
 * many rupees it takes off. Percent rounds down; an amount is never more than the fee.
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
