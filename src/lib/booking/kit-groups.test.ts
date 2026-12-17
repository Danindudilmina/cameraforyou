import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { kitGroups } = await import("./service");

const item = (productId: string, name: string) => ({ productId, name }) as never;

describe("kitGroups (review screen)", () => {
  it("shows a kit with its price and items, and other gear on its own", () => {
    const b = {
      items: [item("a", "Sony A7 III"), item("b", "Sony 50mm"), item("a", "Sony A7 III"), item("c", "Battery"), item("c", "Battery")],
      priceSnapshot: { kits: [{ name: "Wedding kit", qty: 1, total: 27000, items: [{ product_id: "a", name: "Sony A7 III", qty: 1 }, { product_id: "c", name: "Battery", qty: 2 }] }] },
    };
    expect(kitGroups(b)).toEqual({
      kits: [{ name: "Wedding kit", qty: 1, total: 27000, items: ["Sony A7 III", "Battery × 2"] }],
      rest: ["Sony A7 III", "Sony 50mm"],
    });
  });
  it("no kits: everything is listed as before", () => {
    expect(kitGroups({ items: [item("a", "Lens"), item("a", "Lens")], priceSnapshot: {} })).toEqual({ kits: [], rest: ["Lens × 2"] });
  });
});
