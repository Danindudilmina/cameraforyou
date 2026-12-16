import { describe, expect, it } from "vitest";
import { parseCart, serializeCart } from "./cart";

const a = "11111111-1111-4111-8111-111111111111";
const b = "22222222-2222-4222-8222-222222222222";

describe("cart cookie", () => {
  it("round-trips", () => {
    expect(parseCart(serializeCart([{ id: a, qty: 2 }, { id: b, qty: 1 }]))).toEqual([{ id: a, qty: 2 }, { id: b, qty: 1 }]);
  });
  it("ignores junk, duplicates and silly quantities", () => {
    expect(parseCart(`${a}:99,nope:1,${a}:1,${b}:0,${b}:x`)).toEqual([{ id: a, qty: 5 }, { id: b, qty: 1 }]);
    expect(parseCart("")).toEqual([]);
    expect(parseCart(null)).toEqual([]);
  });
});

describe("kit lines", () => {
  it("keeps kit lines (k + id) apart from gear", async () => {
    const { parseCart, isKitLine, kitLineId } = await import("./cart");
    const id = "0f0e0d0c-0b0a-4000-8000-000000000001";
    const lines = parseCart(`${id}:1,${kitLineId(id)}:2,kbad:1`);
    expect(lines).toEqual([{ id, qty: 1 }, { id: `k${id}`, qty: 2 }]);
    expect(lines.map(isKitLine)).toEqual([false, true]);
  });
});
