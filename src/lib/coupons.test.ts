import { describe, expect, it } from "vitest";
import { checkCoupon, chooseDiscount, cleanCode, endOfColomboDay, type Coupon } from "./coupons";

const base: Coupon = { id: "c", code: "NEWYEAR", kind: "percent", value: 10, validFrom: null, validTo: null, maxUses: null, minSpend: 0, active: true, canCombine: false };
const now = new Date("2026-12-20T10:00:00+05:30");

describe("coupons", () => {
  it("takes a percent off the rental fee, rounded down", () => {
    expect(checkCoupon(base, 19_005, 0, now)).toEqual({ ok: true, amount: 1900 });
  });
  it("never takes more than the rental fee", () => {
    expect(checkCoupon({ ...base, kind: "amount", value: 50_000 }, 19_000, 0, now)).toEqual({ ok: true, amount: 19_000 });
  });
  it("checks minimum spend on the rental fee", () => {
    expect(checkCoupon({ ...base, minSpend: 20_000 }, 19_999, 0, now)).toEqual({ ok: false, reason: "minSpend" });
    expect(checkCoupon({ ...base, minSpend: 20_000 }, 20_000, 0, now).ok).toBe(true);
  });
  it("respects the usage limit", () => {
    expect(checkCoupon({ ...base, maxUses: 3 }, 10_000, 3, now)).toEqual({ ok: false, reason: "usedUp" });
    expect(checkCoupon({ ...base, maxUses: 3 }, 10_000, 2, now).ok).toBe(true);
  });
  it("respects start and expiry dates (Colombo days)", () => {
    expect(checkCoupon({ ...base, validTo: endOfColomboDay("2026-12-19") }, 10_000, 0, now)).toEqual({ ok: false, reason: "expired" });
    expect(checkCoupon({ ...base, validTo: endOfColomboDay("2026-12-20") }, 10_000, 0, now).ok).toBe(true);
    expect(checkCoupon({ ...base, validFrom: "2026-12-21T00:00:00+05:30" }, 10_000, 0, now)).toEqual({ ok: false, reason: "notYet" });
    expect(checkCoupon({ ...base, active: false }, 10_000, 0, now)).toEqual({ ok: false, reason: "inactive" });
  });
  it("tidies typed codes", () => {
    expect(cleanCode(" new year 10 ")).toBe("NEWYEAR10");
    expect(cleanCode("new-year-10")).toBe("NEWYEAR10");
  });
});

describe("coupon or long-rental discount", () => {
  // 3 days at Rs 10,000 = Rs 30,000 full price; 10% long-rental discount = Rs 27,000.
  it("does not combine by default: a bigger coupon wins on the full price", () => {
    expect(chooseDiscount({ ...base, value: 20 }, 30_000, 27_000, 0, now)).toEqual({ use: "coupon", amount: 6000, dropLongRental: true });
  });
  it("does not combine by default: a smaller coupon loses to the long-rental discount", () => {
    expect(chooseDiscount({ ...base, value: 5 }, 30_000, 27_000, 0, now)).toEqual({ use: "longRental" });
  });
  it("equal savings keep the long-rental discount", () => {
    expect(chooseDiscount({ ...base, value: 10 }, 30_000, 27_000, 0, now)).toEqual({ use: "longRental" });
  });
  it("can combine: comes off after the long-rental discount", () => {
    expect(chooseDiscount({ ...base, value: 10, canCombine: true }, 30_000, 27_000, 0, now)).toEqual({ use: "coupon", amount: 2700, dropLongRental: false });
  });
  it("no long-rental discount: the coupon just applies", () => {
    expect(chooseDiscount({ ...base, value: 5 }, 20_000, 20_000, 0, now)).toEqual({ use: "coupon", amount: 1000, dropLongRental: false });
  });
  it("minimum spend is checked on the price the coupon comes off", () => {
    expect(chooseDiscount({ ...base, value: 20, minSpend: 28_000 }, 30_000, 27_000, 0, now)).toEqual({ use: "coupon", amount: 6000, dropLongRental: true });
    expect(chooseDiscount({ ...base, value: 20, minSpend: 28_000, canCombine: true }, 30_000, 27_000, 0, now)).toEqual({ use: "none", reason: "minSpend" });
  });
});
