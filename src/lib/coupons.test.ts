import { describe, expect, it } from "vitest";
import { checkCoupon, cleanCode, endOfColomboDay, type Coupon } from "./coupons";

const base: Coupon = { id: "c", code: "NEWYEAR", kind: "percent", value: 10, validFrom: null, validTo: null, maxUses: null, minSpend: 0, active: true };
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
