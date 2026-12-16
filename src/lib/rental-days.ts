/**
 * Days charged (spec section 7, "Price calculation"):
 * total hours ÷ 24, rounded up, after ignoring up to `graceHours` of extra time. Minimum 1 day.
 *
 * The full price calculation (discounts, advance, deposit) runs on the server in Phase 3.
 * `graceHours` comes from Settings (starting value 2, not yet confirmed by the owner).
 */
export function chargedDays(pickup: Date, ret: Date, graceHours = 2): number {
  const hours = (ret.getTime() - pickup.getTime()) / 3_600_000;
  if (!(hours > 0)) throw new Error("Return must be after pickup");
  return Math.max(1, Math.ceil((hours - graceHours) / 24 - 1e-9));
}
