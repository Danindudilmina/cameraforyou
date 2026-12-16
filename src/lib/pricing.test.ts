import { describe, expect, it } from "vitest";
import { rentalPrice, type DiscountTier } from "./pricing";
import { chargedDays } from "./rental-days";

const tiers: DiscountTier[] = [
  { min_days: 3, percent: 10 },
  { min_days: 7, percent: 25 },
];
const at = (h: number) => new Date(Date.UTC(2026, 11, 19, 3, 30) + h * 3_600_000);
const pickup = at(0);

describe("spec section 7 examples, item at Rs 10,000 a day", () => {
  it.each([
    ["25 hours", 25, 1, 10_000],
    ["27 hours", 27, 2, 20_000],
    ["3 days", 72, 3, 27_000],
    ["6 days (the 7-day price)", 144, 6, 52_500],
    ["7 days", 168, 7, 52_500],
  ])("%s", (_label, hours, days, total) => {
    const d = chargedDays(pickup, at(hours as number), 2);
    expect(d).toBe(days);
    expect(rentalPrice(10_000, d, tiers).total).toBe(total);
  });
});

describe("rentalPrice", () => {
  it("6 days notes that it is capped at the 7-day price", () => {
    const p = rentalPrice(10_000, 6, tiers);
    expect(p.cappedAtDays).toBe(7);
    expect(p.fullPrice).toBe(60_000);
    expect(p.discount).toBe(7_500);
  });

  it("a longer rental never costs less than a shorter one", () => {
    for (const daily of [1_000, 2_500, 7_777, 10_000, 12_345]) {
      let prev = 0;
      for (let d = 1; d <= 40; d++) {
        const t = rentalPrice(daily, d, tiers).total;
        expect(t).toBeGreaterThanOrEqual(prev);
        prev = t;
      }
    }
  });

  it("whole rupees only", () => {
    const p = rentalPrice(3_333, 3, tiers);
    expect(Number.isInteger(p.total)).toBe(true);
    expect(p.total).toBe(Math.round(3_333 * 3 * 0.9));
  });

  it("no discounts when there are no tiers", () => {
    expect(rentalPrice(4_500, 10, []).total).toBe(45_000);
  });

  it("a product can override the levels", () => {
    expect(rentalPrice(10_000, 3, [{ min_days: 2, percent: 5 }]).total).toBe(28_500);
  });

  it("rejects bad input", () => {
    expect(() => rentalPrice(0, 1, tiers)).toThrow();
    expect(() => rentalPrice(100.5, 1, tiers)).toThrow();
    expect(() => rentalPrice(100, 0, tiers)).toThrow();
  });
});
