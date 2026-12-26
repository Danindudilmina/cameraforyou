/**
 * The price of a booking when its dates change: worked out the same way as when it was booked, with
 * the day prices, discounts and coupon agreed then. Pure function, tested in reprice.test.ts.
 *
 * - Gear on its own uses its own discounts when it has them, otherwise the shop's.
 * - A kit is charged at the kit's price, never as its parts added up.
 * - The coupon is worked out again on the new price. Gear added at the counter is outside it, as it was when added.
 * - A discount staff gave stays.
 */
import { rentalPrice, type DiscountTier } from "@/lib/pricing";
import { splitKitTotal } from "@/lib/kits";
import { chooseDiscount, type Coupon } from "@/lib/coupons";
import type { BookingView } from "./service";

export type SavedCoupon = { code: string; amount: number; kind?: Coupon["kind"]; value?: number; min_spend?: number; can_combine?: boolean };
type SavedLine = { product_id: string; qty: number; daily_price: number; full_price?: number; total?: number; tiers?: DiscountTier[] | null };
type SavedKit = { kit_id: string; qty: number; daily_price?: number; full_price?: number; total: number; tiers?: DiscountTier[] | null; items: { product_id: string; qty: number }[] };

const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const sum = (ns: number[]) => ns.reduce((n, x) => n + x, 0);
export const savedLines = (b: Pick<BookingView, "priceSnapshot">) => list<SavedLine>(b.priceSnapshot.lines);
export const savedKits = (b: Pick<BookingView, "priceSnapshot">) => list<SavedKit>(b.priceSnapshot.kits);
export const savedCoupon = (b: Pick<BookingView, "priceSnapshot">) => (b.priceSnapshot.coupon ?? null) as SavedCoupon | null;

export type RepriceRules = {
  /** The shop's long-rental discounts saved on the booking. */
  shop: DiscountTier[];
  /** Own discounts by product id and kit id today: only used for bookings made before they were saved on the booking. */
  own: Map<string, DiscountTier[] | null>;
  /** How the coupon works, when the booking does not have it saved. */
  coupon?: Pick<Coupon, "kind" | "value" | "minSpend" | "canCombine"> | null;
  staffDiscount: number;
};

export type Repriced = {
  fee: number;
  /** New price of each booking item, by item id. */
  items: Map<string, number>;
  coupon: number;
  /** Long-rental discount on what was booked, plus what staff gave. */
  discount: number;
  staff: number;
  lines: unknown[];
  kits: unknown[];
};

export function reprice(b: Pick<BookingView, "items" | "priceSnapshot">, days: number, r: RepriceRules): Repriced {
  const lines = savedLines(b);
  const saved = savedCoupon(b);
  // The same gear can be there at two prices, when one replaced a cheaper item (change-price.ts).
  const lineOf = (i: { productId: string; dailyPrice: number }) => lines.find((l) => l.product_id === i.productId && l.daily_price === i.dailyPrice) ?? lines.find((l) => l.product_id === i.productId);
  const ownTiers = (id: string, was?: { tiers?: DiscountTier[] | null }) => (was && "tiers" in was ? was.tiers : r.own.get(id)) ?? r.shop;

  // A kit counts as a kit only while all its items are marked as part of it.
  const kits = savedKits(b).map((k) => {
    const items = b.items.filter((i) => i.kitId === k.kit_id && !i.addedAtPickup);
    return { k, items, whole: Boolean(k.daily_price) && items.length > 0 && items.length === k.qty * sum(k.items.map((i) => i.qty)) };
  });
  const inKit = new Set(kits.filter((x) => x.whole).flatMap((x) => x.items.map((i) => i.id)));
  const single = b.items.filter((i) => !inKit.has(i.id));
  const booked = single.filter((i) => !i.addedAtPickup);

  const priceAll = (longRental: boolean) => {
    const t = (tiers: DiscountTier[]) => (longRental ? tiers : []);
    const items = new Map<string, number>();
    // Gear added later never had the coupon, so it keeps its long-rental discount either way.
    for (const i of single) items.set(i.id, rentalPrice(i.dailyPrice, days, i.addedAtPickup ? ownTiers(i.productId) : t(ownTiers(i.productId, lineOf(i)))).total);
    for (const { k, items: parts, whole } of kits) {
      if (!whole) continue;
      const total = rentalPrice(k.daily_price!, days, t(ownTiers(k.kit_id, k))).total * k.qty;
      splitKitTotal(total, parts).forEach((x, n) => items.set(parts[n].id, x));
    }
    return items;
  };

  let items = priceAll(true);
  const bookedIds = [...booked.map((i) => i.id), ...inKit];
  const of = (m: Map<string, number>) => sum(bookedIds.map((id) => m.get(id)!));
  const full = priceAll(false);
  let coupon = 0;
  if (saved) {
    const rule =
      saved.kind && saved.value !== undefined ? { kind: saved.kind, value: saved.value, minSpend: saved.min_spend ?? 0, canCombine: saved.can_combine ?? false } : r.coupon;
    if (!rule) coupon = Math.min(saved.amount, of(items));
    else {
      // It was valid when they booked: its dates and number of uses no longer matter.
      const c = chooseDiscount({ ...rule, id: "", code: saved.code, active: true, validFrom: null, validTo: null, maxUses: null }, of(full), of(items), 0, new Date());
      if (c.use === "coupon") {
        coupon = c.amount;
        if (c.dropLongRental) items = new Map([...items].map(([id, x]) => [id, bookedIds.includes(id) ? full.get(id)! : x]));
      }
    }
  }
  const before = sum([...items.values()]) - coupon;
  const staff = Math.min(r.staffDiscount, before);
  const longRental = of(full) - of(items);

  const dropped = longRental === 0;
  const price = (daily: number, tiers: DiscountTier[]) => rentalPrice(daily, days, dropped ? [] : tiers);
  const show = <T extends { daily_price?: number }>(l: T, tiers: DiscountTier[]) => {
    const p = price(l.daily_price!, tiers);
    return { ...l, full_price: p.fullPrice, total: p.total, discount_percent: p.discountPercent, capped_at_days: p.cappedAtDays ?? null };
  };
  return {
    fee: before - staff,
    items,
    coupon,
    discount: longRental + staff,
    staff,
    lines: lines.map((l) => show(l, ownTiers(l.product_id, l))),
    kits: kits.map(({ k, whole }) => (whole ? show(k, ownTiers(k.kit_id, k)) : k)),
  };
}
