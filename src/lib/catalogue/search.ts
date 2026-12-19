/**
 * Catalogue search, filters and sort. Pure functions over the (small) cached catalogue, so they
 * are fast and tested. Search accepts model names and common spellings ("sony a7iii", "a7 3",
 * "50mm") and tolerates small typing mistakes.
 */

export type CatalogueProduct = {
  id: string;
  slug: string;
  name: string;
  summary: string | null;
  categorySlug: string;
  brandSlug: string | null;
  brandName: string | null;
  mount: string | null;
  sensor: string | null;
  shootTypes: string[];
  searchTerms: string[];
  dailyPrice: number;
  popular: boolean;
  createdAt: string;
  isDemo: boolean;
};

export type SortKey = "recommended" | "price-asc" | "price-desc" | "newest";
export const sortKeys: SortKey[] = ["recommended", "price-asc", "price-desc", "newest"];

export type Filters = {
  q?: string;
  category?: string;
  brands?: string[];
  mounts?: string[];
  sensors?: string[];
  shoot?: string[];
  minPrice?: number;
  maxPrice?: number;
  /**
   * Only gear free on the chosen dates. Owner decision (20 Dec 2026): this is the default once
   * dates are chosen, so leaving it out means "on"; only `false` shows gear that is not free.
   */
  freeOnly?: boolean;
};

const ROMAN: Record<string, string> = { ii: "2", iii: "3", iv: "4", v: "5" };

/** Lowercase, drop accents and punctuation, split letters from numbers, turn mark numbers into digits. */
export function tokens(text: string): string[] {
  const clean = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/f\/(\d)/g, "f$1")
    .replace(/[^a-z0-9.]+/g, " ")
    .replace(/(\d)\.(?!\d)/g, "$1")
    .trim();
  const out: string[] = [];
  for (const raw of clean.split(/\s+/)) {
    if (!raw) continue;
    // "a7iii" -> "a7", "3" (a mark number written straight after the model number)
    const mark = raw.match(/^([a-z]*\d+)(iii|ii|iv)$/);
    if (mark) {
      out.push(mark[1], ROMAN[mark[2]]);
      continue;
    }
    out.push(ROMAN[raw] ?? raw);
  }
  return out;
}

/** All tokens joined with no spaces: "Sony A7 III" -> "sonya73". */
export function compact(text: string): string {
  return tokens(text).join("");
}

function editDistanceAtMost1(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    // swapped neighbours count as one mistake
    if (la === lb && a[i] === b[j + 1] && a[i + 1] === b[j]) {
      i += 2;
      j += 2;
      continue;
    }
    if (la > lb) i++;
    else if (lb > la) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (la - i) + (lb - j) <= 1;
}

function haystack(p: CatalogueProduct) {
  const fields = [p.name, p.brandName ?? "", p.summary ?? "", p.mount ?? "", p.sensor ?? "", ...p.searchTerms];
  const words = new Set(fields.flatMap(tokens));
  const compacts = fields.map(compact).concat(p.searchTerms.map(compact));
  // "Sony A7 III" -> also "a73" (model without brand), so "a7 3" and "a7iii" both match.
  const nameWords = tokens(p.name);
  for (let i = 0; i < nameWords.length; i++) compacts.push(nameWords.slice(i).join(""));
  return { words, compacts };
}

/** 0 = no match. Higher is a better match. */
export function matchScore(p: CatalogueProduct, query: string): number {
  const q = tokens(query);
  if (!q.length) return 1;
  const { words, compacts } = haystack(p);
  const qCompact = q.join("");

  // The whole query typed without spaces ("a7iii", "sonya73")
  if (compacts.some((c) => c === qCompact)) return 100;
  if (qCompact.length >= 3 && compacts.some((c) => c.startsWith(qCompact))) return 80;

  let score = 0;
  for (const t of q) {
    if (words.has(t)) {
      score += 10;
      continue;
    }
    if (t.length >= 2 && [...words].some((w) => w.startsWith(t))) {
      score += 7;
      continue;
    }
    if (t.length >= 2 && compacts.some((c) => c.includes(t))) {
      score += 5;
      continue;
    }
    if (t.length >= 4 && [...words].some((w) => w.length >= 4 && editDistanceAtMost1(w, t))) {
      score += 4;
      continue;
    }
    return 0; // every word must match something
  }
  return score;
}

export type Availability = { freeUnits: number; nextFree: string | null };

export function applyFilters(
  products: CatalogueProduct[],
  f: Filters,
  availability?: Map<string, Availability> | null,
): { product: CatalogueProduct; score: number }[] {
  const out: { product: CatalogueProduct; score: number }[] = [];
  for (const p of products) {
    if (f.category && p.categorySlug !== f.category) continue;
    if (f.brands?.length && !(p.brandSlug && f.brands.includes(p.brandSlug))) continue;
    if (f.mounts?.length && !(p.mount && f.mounts.includes(p.mount))) continue;
    if (f.sensors?.length && !(p.sensor && f.sensors.includes(p.sensor))) continue;
    if (f.shoot?.length && !f.shoot.some((s) => p.shootTypes.includes(s))) continue;
    if (f.minPrice != null && p.dailyPrice < f.minPrice) continue;
    if (f.maxPrice != null && p.dailyPrice > f.maxPrice) continue;
    if (f.freeOnly !== false && availability && !((availability.get(p.id)?.freeUnits ?? 0) > 0)) continue;
    const score = f.q ? matchScore(p, f.q) : 1;
    if (score > 0) out.push({ product: p, score });
  }
  return out;
}

/** Unavailable gear always moves to the end; it is never hidden without explanation. */
export function sortProducts(
  rows: { product: CatalogueProduct; score: number }[],
  sort: SortKey,
  availability?: Map<string, Availability> | null,
): CatalogueProduct[] {
  const free = (p: CatalogueProduct) => (availability ? ((availability.get(p.id)?.freeUnits ?? 0) > 0 ? 0 : 1) : 0);
  const by: Record<SortKey, (a: (typeof rows)[number], b: (typeof rows)[number]) => number> = {
    recommended: (a, b) => b.score - a.score || Number(b.product.popular) - Number(a.product.popular) || a.product.name.localeCompare(b.product.name),
    "price-asc": (a, b) => a.product.dailyPrice - b.product.dailyPrice,
    "price-desc": (a, b) => b.product.dailyPrice - a.product.dailyPrice,
    newest: (a, b) => b.product.createdAt.localeCompare(a.product.createdAt),
  };
  return [...rows].sort((a, b) => free(a.product) - free(b.product) || by[sort](a, b)).map((r) => r.product);
}

// ---------------------------------------------------------------------------
// Filters live in the URL so a filtered page can be shared.
// ---------------------------------------------------------------------------
type Params = Record<string, string | string[] | undefined>;
const list = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v : v ? [v] : []).flatMap((s) => s.split(",")).map((s) => s.trim()).filter(Boolean).slice(0, 20);
const int = (v: string | string[] | undefined) => {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n >= 0 ? n : undefined;
};

export function parseFilters(params: Params): { filters: Filters; sort: SortKey } {
  const q = (Array.isArray(params.q) ? params.q[0] : params.q)?.slice(0, 80).trim() || undefined;
  const sortRaw = Array.isArray(params.sort) ? params.sort[0] : params.sort;
  const sort = sortKeys.includes(sortRaw as SortKey) ? (sortRaw as SortKey) : "recommended";
  return {
    sort,
    filters: {
      q,
      brands: list(params.brand),
      mounts: list(params.mount),
      sensors: list(params.sensor),
      shoot: list(params.shoot),
      minPrice: int(params.min),
      maxPrice: int(params.max),
      freeOnly: params.free === "0" ? false : undefined,
    },
  };
}

export function filtersToSearch(f: Filters, sort: SortKey): string {
  const s = new URLSearchParams();
  if (f.q) s.set("q", f.q);
  if (f.brands?.length) s.set("brand", f.brands.join(","));
  if (f.mounts?.length) s.set("mount", f.mounts.join(","));
  if (f.sensors?.length) s.set("sensor", f.sensors.join(","));
  if (f.shoot?.length) s.set("shoot", f.shoot.join(","));
  if (f.minPrice != null) s.set("min", String(f.minPrice));
  if (f.maxPrice != null) s.set("max", String(f.maxPrice));
  if (f.freeOnly === false) s.set("free", "0");
  if (sort !== "recommended") s.set("sort", sort);
  const str = s.toString();
  return str ? `?${str}` : "";
}

/** Number of filters in use (shown on the Filters button). Search and sort are not counted. */
export function activeFilterCount(f: Filters): number {
  return (
    (f.brands?.length ?? 0) +
    (f.mounts?.length ?? 0) +
    (f.sensors?.length ?? 0) +
    (f.shoot?.length ?? 0) +
    (f.minPrice != null || f.maxPrice != null ? 1 : 0) +
    (f.freeOnly === false ? 1 : 0)
  );
}
