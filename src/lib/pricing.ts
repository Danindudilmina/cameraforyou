/**
 * Rental price (spec section 7, "Price calculation"). Whole rupees only. Runs on the server:
 * a price from the browser is never trusted.
 *
 * - The discount for the number of days applies to the whole rental.
 * - A longer rental never costs less than a shorter one: if a higher discount level would give a
 *   lower total, that lower total is charged.
 */

export type DiscountTier = { min_days: number; percent: number };

export type RentalPrice = {
  days: number;
  dailyPrice: number;
  /** daily price × days, before any discount */
  fullPrice: number;
  /** what is charged */
  total: number;
  /** fullPrice - total */
  discount: number;
  /** discount level used for the total (0 = none) */
  discountPercent: number;
  /** set when the total is capped at the price of a longer rental (e.g. 6 days charged at the 7-day price) */
  cappedAtDays?: number;
};

function tierFor(days: number, tiers: readonly DiscountTier[]): number {
  let best = 0;
  for (const t of tiers) if (days >= t.min_days && t.percent > best) best = t.percent;
  return best;
}

function discounted(dailyPrice: number, days: number, percent: number): number {
  // Integer maths: round to the nearest rupee.
  return Math.round((dailyPrice * days * (100 - percent)) / 100);
}

export function rentalPrice(dailyPrice: number, days: number, tiers: readonly DiscountTier[]): RentalPrice {
  if (!Number.isInteger(dailyPrice) || dailyPrice <= 0) throw new Error("Daily price must be a whole number above 0");
  if (!Number.isInteger(days) || days < 1) throw new Error("Days must be a whole number, at least 1");

  const fullPrice = dailyPrice * days;
  const ownPercent = tierFor(days, tiers);
  let total = discounted(dailyPrice, days, ownPercent);
  let discountPercent = ownPercent;
  let cappedAtDays: number | undefined;

  // Never more than any longer rental: compare with each higher discount level's starting day.
  for (const t of tiers) {
    if (t.min_days <= days) continue;
    const longer = discounted(dailyPrice, t.min_days, tierFor(t.min_days, tiers));
    if (longer < total) {
      total = longer;
      cappedAtDays = t.min_days;
      discountPercent = Math.round(((fullPrice - total) / fullPrice) * 100);
    }
  }

  return { days, dailyPrice, fullPrice, total, discount: fullPrice - total, discountPercent, ...(cappedAtDays ? { cappedAtDays } : {}) };
}
