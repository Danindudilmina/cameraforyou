import { describe, expect, it } from "vitest";
import { DEFAULT_FINDER_RULES, finderResults, readBudget, readFinderRules, type FinderRules } from "./finder";
import type { CatalogueProduct } from "@/lib/catalogue/search";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const p = (n: number, cat: string, price: number, shoot: string[], popular = false): CatalogueProduct => ({
  id: id(n), slug: `p${n}`, name: `P${n}`, summary: null, categorySlug: cat, brandSlug: null, brandName: null, mount: null, sensor: null,
  shootTypes: shoot, searchTerms: [], dailyPrice: price, popular, createdAt: "2026-01-01", isDemo: false,
});
const cats = [{ slug: "cameras", name: "Cameras" }, { slug: "lenses", name: "Lenses" }, { slug: "lighting", name: "Lighting" }];
const products = [p(1, "cameras", 9000, ["wedding"]), p(2, "cameras", 6000, ["wedding"], true), p(3, "lenses", 3000, ["wedding", "portrait"]), p(4, "lenses", 12000, ["wildlife"]), p(5, "lighting", 2000, [])];
const rules = (over: Partial<FinderRules["types"]["wedding"]> = {}): FinderRules => ({ ...DEFAULT_FINDER_RULES, types: { ...DEFAULT_FINDER_RULES.types, wedding: { ...DEFAULT_FINDER_RULES.types.wedding, ...over } } });

describe("gear finder", () => {
  it("shows gear tagged for the shoot, grouped by category, popular then cheapest first", () => {
    const r = finderResults(products, cats, rules(), "wedding", null);
    expect(r.map((g) => g.category.slug)).toEqual(["cameras", "lenses"]);
    expect(r[0].products.map((x) => x.slug)).toEqual(["p2", "p1"]);
  });

  it("puts the owner's picks first, even untagged gear", () => {
    const r = finderResults(products, cats, rules({ picks: [id(1), id(5)] }), "wedding", null);
    expect(r[0].products.map((x) => x.slug)).toEqual(["p1", "p2"]);
    expect(r.map((g) => g.category.slug)).toEqual(["cameras", "lenses", "lighting"]);
  });

  it("keeps to the daily budget", () => {
    const r = finderResults(products, cats, rules(), "wedding", 5000);
    expect(r.flatMap((g) => g.products.map((x) => x.slug))).toEqual(["p3"]);
  });

  it("shows nothing for a shoot type the owner switched off", () => {
    expect(finderResults(products, cats, rules({ on: false }), "wedding", null)).toEqual([]);
  });

  it("reads saved rules safely and only accepts the owner's budget steps", () => {
    const r = readFinderRules({ budgets: [20000, 5000], types: { wedding: { on: false, tip: "Bring two bodies", picks: [] }, video: { on: "yes" } } });
    expect(r.budgets).toEqual([5000, 20000]);
    expect(r.types.wedding).toEqual({ on: false, tip: "Bring two bodies", picks: [] });
    expect(r.types.video.on).toBe(true);
    expect(readFinderRules(null)).toEqual(DEFAULT_FINDER_RULES);
    expect(readBudget("5000", r)).toBe(5000);
    expect(readBudget("7000", r)).toBeNull();
    expect(readBudget(undefined, r)).toBeNull();
  });
});
