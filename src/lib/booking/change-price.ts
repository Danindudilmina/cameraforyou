/**
 * What a booking costs after one item is changed for another (owner, 26 Dec 2026).
 *
 * - Our problem (lost, broken, not back in time): the customer never pays more. A dearer item keeps
 *   the old price; a cheaper one costs its own price.
 * - The customer asked: the new item's own price.
 * - An item in a kit: the kit keeps its price. Only for a problem on our side.
 *
 * The day price is saved on the item, so a later date change and a late fee follow the same rule.
 * Pure function, tested in change-price.test.ts.
 */
import type { DiscountTier } from "@/lib/pricing";
import { reprice, savedLines, type Repriced, type RepriceRules } from "./reprice";
import type { BookingView } from "./service";

/** Why an item is changed. All but the last are a problem on our side. */
export const CHANGE_REASONS = ["lost", "broken", "not_back", "other_ours", "asked"] as const;
export type ChangeReason = (typeof CHANGE_REASONS)[number];
export const isOurProblem = (r: ChangeReason) => r !== "asked";

export type NewItem = { productId: string; name: string; dailyPrice: number; deposit: number; tiers: DiscountTier[] | null };
export type ChangedPrice = {
  fee: number;
  /** Saved on the changed item. */
  item: { dailyPrice: number; deposit: number; lineTotal: number };
  /** The new price in detail, or null when the saved prices don't explain the old total (then only the difference is used). */
  detail: Repriced | null;
};

export function priceAfterChange(b: Pick<BookingView, "items" | "priceSnapshot" | "chargedDays" | "rentalFee">, itemId: string, next: NewItem, ours: boolean, r: RepriceRules): ChangedPrice | null {
  const old = b.items.find((i) => i.id === itemId);
  if (!old) return null;
  const deposit = ours ? Math.min(old.deposit, next.deposit) : next.deposit;
  if (old.kitId) {
    if (!ours) return null;
    return { fee: b.rentalFee, item: { dailyPrice: Math.min(old.dailyPrice, next.dailyPrice), deposit: old.deposit, lineTotal: old.lineTotal }, detail: null };
  }

  const lines = savedLines(b);
  const at = old.addedAtPickup ? -1 : lines.findIndex((l) => l.product_id === old.productId && l.daily_price === old.dailyPrice);
  const was = at >= 0 && "tiers" in lines[at] ? (lines[at].tiers ?? null) : (r.own.get(old.productId) ?? null);
  const now = reprice(b, b.chargedDays, r);

  const withPrice = (dailyPrice: number, tiers: DiscountTier[] | null) => {
    const rest = lines.map((l, n) => (n === at ? { ...l, qty: l.qty - 1 } : l)).filter((l) => l.qty > 0);
    const same = rest.findIndex((l) => l.product_id === next.productId && l.daily_price === dailyPrice);
    const added = { product_id: next.productId, name: next.name, qty: 1, daily_price: dailyPrice, deposit, tiers };
    const saved = old.addedAtPickup ? lines : same >= 0 ? rest.map((l, n) => (n === same ? { ...l, qty: l.qty + 1 } : l)) : [...rest, added];
    const items = b.items.map((i) => (i.id === itemId ? { ...i, productId: next.productId, name: next.name, dailyPrice } : i));
    const p = reprice({ items, priceSnapshot: { ...b.priceSnapshot, lines: saved } }, b.chargedDays, { ...r, own: new Map([...r.own, [next.productId, tiers]]) });
    // The total moves by the difference, so nothing else on the booking can change its price.
    return { fee: Math.max(0, b.rentalFee + p.fee - now.fee), item: { dailyPrice, deposit, lineTotal: p.items.get(itemId)! }, detail: now.fee === b.rentalFee ? p : null };
  };

  const own = withPrice(next.dailyPrice, next.tiers);
  if (!ours) return own;
  const kept = withPrice(old.dailyPrice, was);
  return own.fee < kept.fee ? own : kept;
}
