import { describe, expect, it } from "vitest";
import { applyFilters, matchScore, parseFilters, filtersToSearch, sortProducts, tokens, type CatalogueProduct } from "./search";

const base = { summary: null, brandSlug: null, brandName: null, mount: null, sensor: null, shootTypes: [], searchTerms: [], popular: false, createdAt: "2026-12-01", isDemo: true };
const p = (o: Partial<CatalogueProduct> & Pick<CatalogueProduct, "id" | "name" | "categorySlug" | "dailyPrice">): CatalogueProduct => ({ slug: o.id, ...base, ...o });

const a7 = p({ id: "a7", name: "Sony A7 III", brandSlug: "sony", brandName: "Sony", categorySlug: "cameras", mount: "Sony E", sensor: "Full frame", dailyPrice: 8000, shootTypes: ["wedding"], popular: true });
const r6 = p({ id: "r6", name: "Canon EOS R6", brandSlug: "canon", brandName: "Canon", categorySlug: "cameras", mount: "Canon RF", sensor: "Full frame", dailyPrice: 9500, shootTypes: ["wildlife"] });
const fifty = p({ id: "50", name: "Sony FE 50mm f/1.8", brandSlug: "sony", brandName: "Sony", categorySlug: "lenses", mount: "Sony E", dailyPrice: 1500, shootTypes: ["portrait"], createdAt: "2026-12-10" });
const all = [a7, r6, fifty];

const found = (q: string) => all.filter((x) => matchScore(x, q) > 0).map((x) => x.id);

describe("search", () => {
  it("tokens split and turn mark numbers into digits", () => {
    expect(tokens("Sony A7 III")).toEqual(["sony", "a7", "3"]);
    expect(tokens("FE 50mm f/1.8")).toEqual(["fe", "50mm", "f1.8"]);
  });

  it.each([
    ["sony a7iii", ["a7"]],
    ["a7 3", ["a7"]],
    ["a7iii", ["a7"]],
    ["A7III", ["a7"]],
    ["50mm", ["50"]],
    ["sony", ["a7", "50"]],
    ["canon r6", ["r6"]],
    ["cannon", ["r6"]], // typo
    ["snoy", ["a7", "50"]], // swapped letters
    ["full frame", ["a7", "r6"]],
    ["nikon", []],
  ])("%s", (q, ids) => {
    expect(found(q).sort()).toEqual([...ids].sort());
  });

  it("a brand plus model only finds that model", () => {
    expect(matchScore(fifty, "sony a7")).toBe(0);
    expect(matchScore(a7, "sony a7")).toBeGreaterThan(0);
  });
});

describe("filters and sort", () => {
  it("filters by category, brand, mount, shoot type and price", () => {
    const ids = (f: Parameters<typeof applyFilters>[1]) => applyFilters(all, f).map((r) => r.product.id).sort();
    expect(ids({ category: "lenses" })).toEqual(["50"]);
    expect(ids({ brands: ["sony"] })).toEqual(["50", "a7"]);
    expect(ids({ mounts: ["Canon RF"] })).toEqual(["r6"]);
    expect(ids({ shoot: ["wedding", "wildlife"] })).toEqual(["a7", "r6"]);
    expect(ids({ minPrice: 2000, maxPrice: 9000 })).toEqual(["a7"]);
  });

  it("free-only uses availability", () => {
    const av = new Map([["a7", { freeUnits: 0, nextFree: "2026-12-22" }], ["r6", { freeUnits: 1, nextFree: null }], ["50", { freeUnits: 2, nextFree: null }]]);
    expect(applyFilters(all, { freeOnly: true }, av).map((r) => r.product.id).sort()).toEqual(["50", "r6"]);
    // The default once dates are chosen: only free gear (owner, 20 Dec 2026).
    expect(applyFilters(all, {}, av).map((r) => r.product.id).sort()).toEqual(["50", "r6"]);
    // "Show gear that isn't free too".
    expect(applyFilters(all, { freeOnly: false }, av).map((r) => r.product.id).sort()).toEqual(["50", "a7", "r6"]);
    // Without dates nothing is hidden.
    expect(applyFilters(all, {}, null)).toHaveLength(3);
  });

  it("unavailable gear moves to the end, whatever the sort", () => {
    const av = new Map([["a7", { freeUnits: 0, nextFree: "2026-12-22" }], ["r6", { freeUnits: 1, nextFree: null }], ["50", { freeUnits: 1, nextFree: null }]]);
    const rows = applyFilters(all, {});
    expect(sortProducts(rows, "price-asc", av).map((x) => x.id)).toEqual(["50", "r6", "a7"]);
    expect(sortProducts(rows, "recommended", null).map((x) => x.id)[0]).toBe("a7");
    expect(sortProducts(rows, "newest", null).map((x) => x.id)[0]).toBe("50");
  });

  it("URL round trip", () => {
    const { filters, sort } = parseFilters({ q: "sony", brand: "sony,canon", min: "1000", free: "0", sort: "price-desc", junk: "x" });
    expect(filters).toMatchObject({ q: "sony", brands: ["sony", "canon"], minPrice: 1000, freeOnly: false });
    expect(sort).toBe("price-desc");
    expect(filtersToSearch(filters, sort)).toBe("?q=sony&brand=sony%2Ccanon&min=1000&free=0&sort=price-desc");
    // Old links with free=1 still mean "only free" (now the default, so it drops out of the link).
    expect(parseFilters({ free: "1" }).filters.freeOnly).toBeUndefined();
    expect(parseFilters({ sort: "evil", min: "-5" })).toMatchObject({ sort: "recommended", filters: { minPrice: undefined } });
  });
});
