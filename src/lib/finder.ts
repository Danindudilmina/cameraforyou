import { z } from "zod";
import type { CatalogueProduct } from "@/lib/catalogue/search";

/*
 * Gear finder (spec 12): plain rules the owner edits in Admin → Gear finder. No AI.
 * A shoot type shows gear tagged with it ("Good for" on the gear form) plus the owner's picks,
 * picks first, within the chosen daily budget, grouped by category.
 */

export const FINDER_TYPES = ["wedding", "portrait", "travel", "video", "wildlife", "events"] as const;
export type FinderType = (typeof FINDER_TYPES)[number];

const typeRule = z.object({
  on: z.boolean(),
  tip: z.string().trim().max(400),
  picks: z.array(z.uuid()).max(30),
});
export const finderRulesSchema = z.object({
  budgets: z.array(z.number().int().min(500).max(1_000_000)).min(1).max(4),
  types: z.object(Object.fromEntries(FINDER_TYPES.map((k) => [k, typeRule])) as Record<FinderType, typeof typeRule>),
});
export type FinderRules = z.infer<typeof finderRulesSchema>;

export const DEFAULT_FINDER_RULES: FinderRules = {
  budgets: [5000, 10000, 20000],
  types: Object.fromEntries(FINDER_TYPES.map((k) => [k, { on: true, tip: "", picks: [] }])) as unknown as FinderRules["types"],
};

/** Saved rules, or the defaults for anything missing or broken. */
export function readFinderRules(value: unknown): FinderRules {
  const v = (value ?? {}) as Partial<FinderRules>;
  const budgets = z.array(z.number().int().min(500)).min(1).max(4).safeParse(v.budgets);
  const types = { ...DEFAULT_FINDER_RULES.types };
  for (const k of FINDER_TYPES) {
    const r = typeRule.safeParse(v.types?.[k]);
    if (r.success) types[k] = r.data;
  }
  return { budgets: budgets.success ? [...new Set(budgets.data)].sort((a, b) => a - b) : DEFAULT_FINDER_RULES.budgets, types };
}

export function isFinderType(x: unknown): x is FinderType {
  return typeof x === "string" && (FINDER_TYPES as readonly string[]).includes(x);
}

/** Budget from the address: one of the owner's steps, or null for "no limit". */
export function readBudget(raw: unknown, rules: FinderRules): number | null {
  const n = Number(raw);
  return rules.budgets.includes(n) ? n : null;
}

/**
 * Gear for a shoot type and budget, grouped by category in the catalogue's order.
 * Picks come first in the owner's order, then popular gear, then cheapest first.
 */
export function finderResults<P extends CatalogueProduct>(
  products: P[],
  categories: { slug: string; name: string }[],
  rules: FinderRules,
  type: FinderType,
  budget: number | null,
): { category: { slug: string; name: string }; products: P[] }[] {
  const rule = rules.types[type];
  if (!rule.on) return [];
  const pickOrder = new Map(rule.picks.map((id, i) => [id, i]));
  const matches = products.filter((p) => (pickOrder.has(p.id) || p.shootTypes.includes(type)) && (budget === null || p.dailyPrice <= budget));
  matches.sort((a, b) => {
    const pa = pickOrder.get(a.id) ?? Infinity;
    const pb = pickOrder.get(b.id) ?? Infinity;
    if (pa !== pb) return pa - pb;
    if (a.popular !== b.popular) return a.popular ? -1 : 1;
    return a.dailyPrice - b.dailyPrice || a.name.localeCompare(b.name);
  });
  return categories.map((category) => ({ category, products: matches.filter((p) => p.categorySlug === category.slug) })).filter((g) => g.products.length > 0);
}
