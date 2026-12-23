/**
 * What the rental price is made of, for showing to the customer: each item at its full price, then
 * the discounts, adding up to the rental fee. Pure functions, tested in breakdown.test.ts.
 * Nothing here decides a price: it only explains the one already worked out by the server.
 */
import type { Quote } from "./quote";
import type { BookingView } from "./service";

export type BreakdownLine = { name: string; qty: number; dailyPrice: number; days: number; total: number };
export type Breakdown = { lines: BreakdownLine[]; longRental: number; coupon: { code: string; amount: number } | null; rentalFee: number };

export function quoteBreakdown(q: Pick<Quote, "lines" | "kits" | "days" | "discount" | "coupon" | "rentalFee">): Breakdown {
  const line = (name: string, qty: number, dailyPrice: number): BreakdownLine => ({ name, qty, dailyPrice, days: q.days, total: dailyPrice * q.days * qty });
  return {
    lines: [...q.lines.filter((l) => l.ok).map((l) => line(l.product.name, l.qty, l.product.dailyPrice)), ...q.kits.filter((l) => l.ok).map((l) => line(l.kit.name, l.qty, l.kit.dailyPrice))],
    longRental: q.discount,
    coupon: q.coupon ? { code: q.coupon.code, amount: q.coupon.amount } : null,
    rentalFee: q.rentalFee,
  };
}

type SavedKit = { name: string; qty: number; daily_price?: number; total: number };
const sum = (ns: number[]) => ns.reduce((n, x) => n + x, 0);

/**
 * The same for a saved booking, from the prices saved on it. Returns null when the saved lines do
 * not add up exactly to the rental fee (for example a kit item taken off at pickup): the page then
 * shows the rental as one line rather than a sum that is wrong.
 */
export function bookingBreakdown(b: Pick<BookingView, "items" | "priceSnapshot" | "chargedDays" | "rentalFee" | "coupon">): Breakdown | null {
  const days = b.chargedDays;
  const kits = (Array.isArray(b.priceSnapshot.kits) ? b.priceSnapshot.kits : []) as SavedKit[];
  const inKits = b.items.filter((i) => i.kitId);
  const rest = b.items.filter((i) => !i.kitId);
  const beforeCoupon = b.rentalFee + (b.coupon?.amount ?? 0);
  if (!b.items.length || sum(b.items.map((i) => i.lineTotal)) !== beforeCoupon) return null;
  if (sum(kits.map((k) => k.total * k.qty)) !== sum(inKits.map((i) => i.lineTotal)) || kits.some((k) => !k.daily_price)) return null;

  const lines = new Map<string, BreakdownLine>();
  for (const i of rest) {
    const key = `${i.productId}|${i.dailyPrice}`;
    const l = lines.get(key) ?? { name: i.name, qty: 0, dailyPrice: i.dailyPrice, days, total: 0 };
    l.qty += 1;
    l.total += i.dailyPrice * days;
    lines.set(key, l);
  }
  const all = [...lines.values(), ...kits.map((k) => ({ name: k.name, qty: k.qty, dailyPrice: k.daily_price!, days, total: k.daily_price! * days * k.qty }))];
  const longRental = sum(all.map((l) => l.total)) - beforeCoupon;
  return longRental < 0 ? null : { lines: all, longRental, coupon: b.coupon, rentalFee: b.rentalFee };
}
