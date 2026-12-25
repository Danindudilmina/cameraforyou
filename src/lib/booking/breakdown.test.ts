import { describe, expect, it } from "vitest";
import { bookingBreakdown, quoteBreakdown, staffDiscount, type Breakdown } from "./breakdown";

const item = (productId: string, dailyPrice: number, lineTotal: number, kitId: string | null = null) => ({ productId, name: productId, dailyPrice, lineTotal, kitId }) as never;
const base = { priceSnapshot: {}, chargedDays: 2, coupon: null, discount: 0 };
const adds = (b: Breakdown) => b.lines.reduce((n, l) => n + l.total, 0) - b.longRental - b.staff - (b.coupon?.amount ?? 0);

describe("bookingBreakdown", () => {
  it("groups the same gear and multiplies by days", () => {
    const r = bookingBreakdown({ ...base, items: [item("cam", 9500, 19000), item("bat", 500, 1000), item("bat", 500, 1000)], rentalFee: 21000 })!;
    expect(r.lines.map((l) => [l.name, l.qty, l.total])).toEqual([["cam", 1, 19000], ["bat", 2, 2000]]);
    expect(r.longRental).toBe(0);
    expect(adds(r)).toBe(21000);
  });
  it("shows the long-rental discount and a coupon, adding up to the fee", () => {
    const r = bookingBreakdown({ ...base, chargedDays: 10, items: [item("cam", 1000, 9000)], coupon: { code: "TEN", amount: 500 }, rentalFee: 8500 })!;
    expect(r.longRental).toBe(1000);
    expect(adds(r)).toBe(8500);
  });
  it("tells a discount added by staff from the long-rental one", () => {
    const priceSnapshot = { lines: [{ full_price: 10000, total: 9000, qty: 1 }] };
    expect(staffDiscount({ discount: 1000, priceSnapshot })).toBe(0);
    expect(staffDiscount({ discount: 1500, priceSnapshot })).toBe(500);
    const r = bookingBreakdown({ ...base, chargedDays: 10, priceSnapshot, discount: 1500, items: [item("cam", 1000, 9000)], rentalFee: 8500 })!;
    expect([r.longRental, r.staff]).toEqual([1000, 500]);
    expect(adds(r)).toBe(8500);
  });
  it("shows a kit as one line at the kit's price", () => {
    const priceSnapshot = { kits: [{ name: "Kit", qty: 1, daily_price: 5000, total: 10000 }] };
    const r = bookingBreakdown({ ...base, priceSnapshot, items: [item("a", 4000, 6000, "k"), item("b", 3000, 4000, "k"), item("cam", 1000, 2000)], rentalFee: 12000 })!;
    expect(r.lines.map((l) => [l.name, l.total])).toEqual([["cam", 2000], ["Kit", 10000]]);
    expect(adds(r)).toBe(12000);
  });
  it("gives nothing when the saved lines do not add up", () => {
    const priceSnapshot = { kits: [{ name: "Kit", qty: 1, daily_price: 5000, total: 10000 }] };
    expect(bookingBreakdown({ ...base, priceSnapshot, items: [item("a", 4000, 6000, "k")], rentalFee: 6000 })).toBeNull();
    expect(bookingBreakdown({ ...base, items: [item("cam", 1000, 2000)], rentalFee: 2500 })).toBeNull();
    expect(bookingBreakdown({ ...base, items: [item("cam", 1000, 3000)], rentalFee: 3000 })).toBeNull();
  });
});

describe("quoteBreakdown", () => {
  it("adds up to the rental fee", () => {
    const q = {
      lines: [
        { ok: true, qty: 2, product: { name: "cam", dailyPrice: 1000 } },
        // Not free on these dates: shown in the list, never in the money.
        { ok: false, qty: 1, product: { name: "busy lens", dailyPrice: 9000 } },
      ],
      kits: [{ ok: true, qty: 1, kit: { name: "Kit", dailyPrice: 5000 } }],
      days: 7,
      discount: 4900,
      coupon: null,
      rentalFee: 44100,
    } as never;
    expect(adds(quoteBreakdown(q))).toBe(44100);
    expect(quoteBreakdown(q).lines.map((l) => l.name)).toEqual(["cam", "Kit"]);
  });
});
