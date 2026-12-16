/**
 * Kits: a set of gear booked together at the kit's own price. A kit is free only when every item
 * inside is free, counting everything else in the same booking. Pure functions, tested in kits.test.ts.
 */

export type KitItem = { productId: string; qty: number };

/** How many of this kit can go out, from the free units of each product inside it. */
export function kitFreeCount(items: KitItem[], freeUnits: (productId: string) => number): number {
  if (!items.length) return 0;
  return Math.min(...items.map((i) => Math.floor(freeUnits(i.productId) / i.qty)));
}

/** Units of each product a booking needs: gear on its own plus the gear inside each kit. */
export function unitsNeeded(products: { id: string; qty: number }[], kits: { qty: number; items: KitItem[] }[]): Map<string, number> {
  const need = new Map<string, number>();
  const add = (id: string, n: number) => need.set(id, (need.get(id) ?? 0) + n);
  for (const p of products) add(p.id, p.qty);
  for (const k of kits) for (const i of k.items) add(i.productId, i.qty * k.qty);
  return need;
}

/** Splits a kit's price across its units (bigger daily price, bigger share), adding up exactly. */
export function splitKitTotal(total: number, units: { dailyPrice: number }[]): number[] {
  if (!units.length) return [];
  const weight = units.reduce((n, u) => n + Math.max(1, u.dailyPrice), 0);
  const shares = units.map((u) => Math.floor((total * Math.max(1, u.dailyPrice)) / weight));
  shares[shares.length - 1] += total - shares.reduce((n, s) => n + s, 0);
  return shares;
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
