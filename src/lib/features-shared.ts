/** Phase 6 features, each with its own switch. Order = order on the Settings page. */
export const FEATURE_KEYS = ["deposits", "advance", "late_fee", "cancellation_fee", "reports", "kits", "coupons", "free_alerts", "gear_finder", "reviews"] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];
export type Features = Record<FeatureKey, boolean>;

/** Already part of every booking before they had a switch (26 Dec 2026): on until the owner switches them off. */
const ON_AT_FIRST: readonly FeatureKey[] = ["late_fee", "cancellation_fee"];

/** The saved switches. One never saved is off, except those above. */
export function featuresFrom(saved: unknown): Features {
  const v = (saved ?? {}) as Record<string, unknown>;
  return Object.fromEntries(FEATURE_KEYS.map((k) => [k, typeof v[k] === "boolean" ? v[k] : ON_AT_FIRST.includes(k)])) as Features;
}
