/** Phase 6 features, each with its own switch. Order = order on the Settings page. */
export const FEATURE_KEYS = ["deposits", "shared_stock", "reports", "kits", "coupons", "free_alerts", "gear_finder", "reviews"] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];
export type Features = Record<FeatureKey, boolean>;
