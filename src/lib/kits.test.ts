import { describe, expect, it } from "vitest";
import { kitFreeCount, slugify, splitKitTotal, unitsNeeded } from "./kits";

describe("kits", () => {
  const free = (m: Record<string, number>) => (id: string) => m[id] ?? 0;

  it("is free only when every item inside is free", () => {
    const kit = [
      { productId: "cam", qty: 1 },
      { productId: "bat", qty: 2 },
    ];
    expect(kitFreeCount(kit, free({ cam: 3, bat: 4 }))).toBe(2);
    expect(kitFreeCount(kit, free({ cam: 3, bat: 1 }))).toBe(0); // one battery short
    expect(kitFreeCount(kit, free({ cam: 0, bat: 9 }))).toBe(0); // camera booked
    expect(kitFreeCount([], free({}))).toBe(0);
  });

  it("adds kit contents to gear booked on its own", () => {
    const need = unitsNeeded([{ id: "cam", qty: 1 }], [{ qty: 2, items: [{ productId: "cam", qty: 1 }, { productId: "bat", qty: 2 }] }]);
    expect(Object.fromEntries(need)).toEqual({ cam: 3, bat: 4 });
  });

  it("splits a kit price exactly across its units", () => {
    const s = splitKitTotal(10001, [{ dailyPrice: 9000 }, { dailyPrice: 500 }, { dailyPrice: 500 }]);
    expect(s.reduce((a, b) => a + b, 0)).toBe(10001);
    expect(s[0]).toBeGreaterThan(s[1]);
    expect(splitKitTotal(0, [{ dailyPrice: 0 }])).toEqual([0]);
  });

  it("makes web-address names", () => {
    expect(slugify("Wedding Kit: Sony A7 III + 2 lenses!")).toBe("wedding-kit-sony-a7-iii-2-lenses");
  });
});
