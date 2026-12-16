import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/booking/token";
import { getCatalogue } from "@/lib/catalogue/data";
import { isLive } from "@/lib/launch";
import { getFeatures } from "@/lib/features";
import { getKits } from "@/lib/catalogue/kits";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!(await isLive())) return [];
  const base = siteUrl();
  const [{ products, categories }, features] = await Promise.all([getCatalogue(), getFeatures()]);
  const kits = features.kits ? (await getKits()).filter((k) => !k.isDemo) : [];
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/gear`, changeFrequency: "daily", priority: 0.9 },
    ...categories.map((c) => ({ url: `${base}/gear/${c.slug}`, changeFrequency: "daily" as const, priority: 0.8 })),
    ...products.filter((p) => !p.isDemo).map((p) => ({ url: `${base}/gear/${p.categorySlug}/${p.slug}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...(features.gear_finder ? [{ url: `${base}/finder`, changeFrequency: "monthly" as const, priority: 0.5 }] : []),
    ...(kits.length ? [{ url: `${base}/kits`, changeFrequency: "weekly" as const, priority: 0.7 }] : []),
    ...kits.map((k) => ({ url: `${base}/kits/${k.slug}`, changeFrequency: "weekly" as const, priority: 0.6 })),
    ...["/terms", "/cancellation-policy", "/privacy"].map((path) => ({ url: `${base}${path}`, changeFrequency: "monthly" as const, priority: 0.2 })),
  ];
}
