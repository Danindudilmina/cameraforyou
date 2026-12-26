import { describe, expect, it } from "vitest";
import { priceAfterChange, type NewItem } from "./change-price";
import { bookingBreakdown, staffDiscount } from "./breakdown";
import { reprice, type RepriceRules } from "./reprice";
import type { BookingView } from "./service";

const SHOP = [{ min_days: 3, percent: 10 }];
const rules = (o: Partial<RepriceRules> = {}): RepriceRules => ({ shop: SHOP, own: new Map(), staffDiscount: 0, ...o });
const item = (id: string, dailyPrice: number, o = {}) => ({ id, productId: `p-${id}`, name: id, dailyPrice, deposit: 0, lineTotal: 0, kitId: null, addedAtPickup: false, ...o });
const line = (id: string, daily_price: number, o = {}) => ({ product_id: `p-${id}`, qty: 1, daily_price, tiers: null, ...o });
const gear = (id: string, dailyPrice: number, o: Partial<NewItem> = {}): NewItem => ({ productId: `p-${id}`, name: id, dailyPrice, deposit: 0, tiers: null, ...o });
/** A booking as it is saved, with every price worked out. */
const book = (items: ReturnType<typeof item>[], snapshot: object, days: number, r = rules()) => {
  const raw = { items, priceSnapshot: snapshot, chargedDays: days } as unknown as BookingView;
  const p = reprice(raw, days, r);
  return { ...raw, items: items.map((i) => ({ ...i, lineTotal: p.items.get(i.id)! })), priceSnapshot: { ...snapshot, lines: p.lines, kits: p.kits }, rentalFee: p.fee, discount: p.discount, coupon: p.coupon ? { code: "C", amount: p.coupon } : null } as unknown as BookingView;
};
const change = (b: BookingView, id: string, to: NewItem, ours: boolean, r = rules()) => {
  const c = priceAfterChange(b, id, to, ours, r)!;
  const d = c.detail;
  const saved = { ...b, rentalFee: c.fee, items: b.items.map((i) => (i.id === id ? { ...i, productId: to.productId, name: to.name, dailyPrice: c.item.dailyPrice, lineTotal: c.item.lineTotal } : { ...i, lineTotal: d?.items.get(i.id) ?? i.lineTotal })), ...(d ? { discount: d.discount, coupon: d.coupon ? { code: "C", amount: d.coupon } : null, priceSnapshot: { ...b.priceSnapshot, lines: d.lines, kits: d.kits } } : {}) } as BookingView;
  return { c, saved };
};

describe("price after an item is changed", () => {
  const lostCamera = () => book([item("r6", 9500), item("bat", 500)], { lines: [line("r6", 9500), line("bat", 500)] }, 2);

  it("our problem, dearer gear: the old price, also when the dates change later", () => {
    const { c, saved } = change(lostCamera(), "r6", gear("a7", 12000), true);
    expect([c.fee, c.item.dailyPrice]).toEqual([20000, 9500]);
    expect(bookingBreakdown(saved)).toMatchObject({ rentalFee: 20000, longRental: 0, staff: 0 });
    expect(reprice(saved, 3, rules()).fee).toBe(27000);
  });
  it("our problem, cheaper gear: the lower price", () => {
    const { c, saved } = change(lostCamera(), "r6", gear("z6", 8500), true);
    expect([c.fee, c.item.dailyPrice, c.item.lineTotal]).toEqual([18000, 8500, 17000]);
    expect(bookingBreakdown(saved)).toMatchObject({ rentalFee: 18000 });
  });
  it("the customer asked: the new item's own price, up or down", () => {
    expect(change(lostCamera(), "r6", gear("a7", 12000), false).c.fee).toBe(25000);
    expect(change(lostCamera(), "r6", gear("z6", 8500), false).c.fee).toBe(18000);
  });
  it("our problem: the total decides, so a long-rental discount the new gear doesn't have never costs more", () => {
    const own = [{ min_days: 2, percent: 50 }];
    const b = book([item("r6", 9000)], { lines: [line("r6", 9000, { tiers: own })] }, 2);
    expect(b.rentalFee).toBe(9000);
    const { c, saved } = change(b, "r6", gear("z6", 8500), true);
    expect(c.fee).toBe(9000);
    expect(reprice(saved, 3, rules()).fee).toBe(13500);
  });
  it("our problem: a coupon lost by falling under its minimum never makes it dearer", () => {
    const coupon = { code: "C", amount: 0, kind: "fixed", value: 3000, min_spend: 9000, can_combine: true };
    const b = book([item("r6", 9500)], { lines: [line("r6", 9500)], coupon }, 1);
    expect(b.rentalFee).toBe(6500);
    expect(change(b, "r6", gear("z6", 8500), true).c.fee).toBe(6500);
    expect(change(b, "r6", gear("z6", 8500), false).c.fee).toBe(8500);
  });
  it("a staff discount stays and still adds up", () => {
    const b = book([item("r6", 9500)], { lines: [line("r6", 9500)] }, 1, rules({ staffDiscount: 500 }));
    const { c, saved } = change(b, "r6", gear("z6", 8500), true, rules({ staffDiscount: staffDiscount(b) }));
    expect(c.fee).toBe(8000);
    expect(staffDiscount(saved)).toBe(500);
    expect(bookingBreakdown(saved)).toMatchObject({ staff: 500, rentalFee: 8000 });
  });
  it("one of two of the same, changed for gear already on the booking at another price", () => {
    const b = book([item("r6", 9500), item("r6b", 9500, { productId: "p-r6" }), item("a7", 12000)], { lines: [line("r6", 9500, { qty: 2 }), line("a7", 12000)] }, 1);
    const { c, saved } = change(b, "r6b", gear("a7", 12000), true);
    expect(c.fee).toBe(31000);
    expect(bookingBreakdown(saved)?.lines.map((l) => [l.qty, l.dailyPrice])).toEqual([[1, 9500], [1, 9500], [1, 12000]]);
    expect(change(b, "r6b", gear("a7", 12000), false).c.fee).toBe(33500);
  });
  it("an item in a kit: the kit keeps its price, and only for a problem on our side", () => {
    const kit = { kit_id: "k", name: "Kit", qty: 1, daily_price: 12000, total: 12000, full_price: 12000, items: [{ product_id: "p-a", qty: 1 }, { product_id: "p-b", qty: 1 }] };
    const b = book([item("a", 8000, { kitId: "k" }), item("b", 5000, { kitId: "k" })], { lines: [], kits: [kit] }, 1);
    for (const price of [20000, 1000]) {
      const { c, saved } = change(b, "a", gear("x", price), true);
      expect([c.fee, c.item.dailyPrice]).toEqual([12000, Math.min(8000, price)]);
      expect(bookingBreakdown(saved)).toMatchObject({ rentalFee: 12000 });
      expect(reprice(saved, 2, rules()).fee).toBe(24000);
    }
    expect(priceAfterChange(b, "a", gear("x", 1000), false, rules())).toBeNull();
  });
  it("gear staff added later: priced on its own, outside the saved lines", () => {
    const b = book([item("r6", 9500), item("x", 500, { addedAtPickup: true })], { lines: [line("r6", 9500)] }, 1);
    const { c, saved } = change(b, "x", gear("y", 800), false);
    expect(c.fee).toBe(10300);
    expect((saved.priceSnapshot.lines as unknown[]).length).toBe(1);
  });
  it("an old booking whose saved prices no longer explain its total: only the difference moves", () => {
    const b = { ...lostCamera(), rentalFee: 19000 } as BookingView;
    const { c } = change(b, "r6", gear("z6", 8500), true);
    expect([c.fee, c.detail]).toEqual([17000, null]);
  });
  it("deposit: never higher when it is our problem", () => {
    const b = book([item("r6", 9500, { deposit: 1000 })], { lines: [line("r6", 9500)] }, 1);
    expect(change(b, "r6", gear("a7", 9000, { deposit: 5000 }), true).c.item.deposit).toBe(1000);
    expect(change(b, "r6", gear("a7", 9000, { deposit: 5000 }), false).c.item.deposit).toBe(5000);
  });
});
