/**
 * The cart lives in a cookie: "productId:qty,productId:qty". A kit is "k" + kitId. The server
 * re-checks everything in it.
 */
export const CART_COOKIE = "cfy_cart";
export const MAX_CART_LINES = 20;
export const MAX_QTY = 5;

export type CartLine = { id: string; qty: number };

const UUID = /^k?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Kit lines carry "k" before the kit's id. */
export const kitLineId = (kitId: string) => `k${kitId}`;
export const isKitLine = (l: CartLine) => l.id.startsWith("k");

export function parseCart(raw: string | null | undefined): CartLine[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: CartLine[] = [];
  for (const part of raw.split(",")) {
    const [id, q] = part.split(":");
    const qty = Math.min(MAX_QTY, Math.max(1, Number.parseInt(q ?? "1", 10) || 1));
    if (!id || !UUID.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, qty });
    if (out.length >= MAX_CART_LINES) break;
  }
  return out;
}

export function serializeCart(lines: CartLine[]): string {
  return lines.map((l) => `${l.id}:${l.qty}`).join(",");
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((n, l) => n + l.qty, 0);
}
