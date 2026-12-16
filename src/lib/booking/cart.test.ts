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
