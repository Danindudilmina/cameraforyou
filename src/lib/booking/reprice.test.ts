import { describe, expect, it } from "vitest";
import { reprice, type RepriceRules } from "./reprice";
import { bookingBreakdown, staffDiscount } from "./breakdown";
import type { BookingView } from "./service";

const SHOP = [{ min_days: 3, percent: 10 }, { min_days: 7, percent: 25 }];
const rules = (o: Partial<RepriceRules> = {}): RepriceRules => ({ shop: SHOP, own: new Map(), staffDiscount: 0, ...o });
const item = (id: string, dailyPrice: number, o = {}) => ({ id, productId: `p-${id}`, name: id, dailyPrice, lineTotal: dailyPrice, kitId: null, addedAtPickup: false, ...o });
const booking = (items: unknown[], priceSnapshot = {}) => ({ items, priceSnapshot }) as unknown as BookingView;
/** The booking as it is saved after the change, to check that what the pages show still adds up. */
const after = (b: BookingView, days: number, r = rules()) => {
  const p = reprice(b, days, r);
  return { p, saved: { ...b, items: b.items.map((i) => ({ ...i, lineTotal: p.items.get(i.id)! })), priceSnapshot: { ...b.priceSnapshot, lines: p.lines, kits: p.kits }, chargedDays: days, rentalFee: p.fee, discount: p.discount, coupon: p.coupon ? { code: "TEN", amount: p.coupon } : null } as BookingView };
};

describe("price after a date change", () => {
  it("shop discounts for gear on its own", () => {
    const b = booking([item("a", 2000), item("b", 1000)]);
    expect(reprice(b, 2, rules()).fee).toBe(6000);
    expect(reprice(b, 3, rules()).fee).toBe(8100);
  });
  it("a product's own discounts: 8,500 with 20% from 2 days, 3 days = 20,400", () => {
    const own = [{ min_days: 2, percent: 20 }];
    const line = { product_id: "p-n", qty: 1, daily_price: 8500 };
    expect(reprice(booking([item("n", 8500)], { lines: [{ ...line, tiers: own }] }), 3, rules()).fee).toBe(20400);
    // A booking from before they were saved: today's own discounts.
    expect(reprice(booking([item("n", 8500)], { lines: [line] }), 3, rules({ own: new Map([["p-n", own]]) })).fee).toBe(20400);
    // Saved as "uses the shop's": a discount set later does not change this booking.
    expect(reprice(booking([item("n", 8500)], { lines: [{ ...line, tiers: null }] }), 3, rules({ own: new Map([["p-n", own]]) })).fee).toBe(22950);
  });
  it("a kit costs the kit's price: 12,000 a day, 2 days = 24,000, though its parts cost 11,000", () => {
    const kit = { kit_id: "k", name: "Kit", qty: 1, daily_price: 12000, total: 12000, full_price: 12000, items: [{ product_id: "p-a", qty: 1 }, { product_id: "p-b", qty: 2 }] };
    const b = booking([item("a", 10000, { kitId: "k" }), item("b", 500, { kitId: "k" }), item("c", 500, { kitId: "k" })], { lines: [], kits: [kit] });
    const { p, saved } = after(b, 2);
    expect(p.fee).toBe(24000);
    expect(bookingBreakdown(saved)).toMatchObject({ rentalFee: 24000, longRental: 0 });
    expect(after(b, 3).p.fee).toBe(32400);
  });
  it("a 10% coupon on top of the long-rental discount: 400 a day, 3 days = 972", () => {
    const coupon = { code: "TEN", amount: 80, kind: "percent", value: 10, min_spend: 0, can_combine: true };
    const b = booking([item("a", 400)], { lines: [{ product_id: "p-a", qty: 1, daily_price: 400, full_price: 800, total: 800 }], coupon });
    const { p, saved } = after(b, 3);
    expect([p.fee, p.coupon, p.discount]).toEqual([972, 108, 120]);
    expect(bookingBreakdown(saved)).toMatchObject({ longRental: 120, staff: 0, coupon: { amount: 108 }, rentalFee: 972 });
  });
  it("a coupon that can't be combined: whichever saves the customer more", () => {
    const c = (value: number) => booking([item("a", 1000)], { lines: [{ product_id: "p-a", qty: 1, daily_price: 1000 }], coupon: { code: "X", amount: 200, kind: "percent", value, min_spend: 0, can_combine: false } });
    expect(reprice(c(20), 3, rules())).toMatchObject({ fee: 2400, coupon: 600, discount: 0 });
    expect(reprice(c(5), 3, rules())).toMatchObject({ fee: 2700, coupon: 0, discount: 300 });
  });
  it("a staff discount stays, and is still told apart from the long-rental discount", () => {
    const b = booking([item("a", 2000)], { lines: [{ product_id: "p-a", qty: 1, daily_price: 2000, full_price: 2000, total: 2000 }] });
    const { p, saved } = after(b, 3, rules({ staffDiscount: 500 }));
    expect([p.fee, p.discount]).toEqual([4900, 1100]);
    expect(staffDiscount(saved)).toBe(500);
    expect(bookingBreakdown(saved)).toMatchObject({ longRental: 600, staff: 500, rentalFee: 4900 });
  });
  it("gear added at the counter is priced on its own, outside the coupon", () => {
    const coupon = { code: "TEN", amount: 100, kind: "percent", value: 10, min_spend: 0, can_combine: true };
    const b = booking([item("a", 1000), item("x", 500, { addedAtPickup: true })], { lines: [{ product_id: "p-a", qty: 1, daily_price: 1000 }], coupon });
    expect(reprice(b, 2, rules())).toMatchObject({ fee: 1800 + 1000, coupon: 200 });
  });
});
