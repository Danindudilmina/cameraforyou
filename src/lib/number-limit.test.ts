import { describe, expect, it } from "vitest";
import { createNumberLimit } from "./number-limit";

describe("number checks per visitor", () => {
  it("stops a visitor who asks about too many different numbers", () => {
    const allow = createNumberLimit(3, 1000);
    expect(["1", "2", "3", "4"].map((n) => allow("a", n, 0))).toEqual([true, true, true, false]);
  });
  it("never counts the same number twice, even at the limit", () => {
    const allow = createNumberLimit(2, 1000);
    expect(["1", "1", "2", "1", "2"].map((n) => allow("a", n, 0))).toEqual([true, true, true, true, true]);
  });
  it("keeps visitors apart and lets them ask again later", () => {
    const allow = createNumberLimit(1, 1000);
    expect(allow("a", "1", 0)).toBe(true);
    expect(allow("a", "2", 999)).toBe(false);
    expect(allow("b", "2", 999)).toBe(true);
    expect(allow("a", "2", 1000)).toBe(true);
  });
});
