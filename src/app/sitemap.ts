import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/booking/token";
import { getCatalogue } from "@/lib/catalogue/data";
import { isLive } from "@/lib/launch";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!(await isLive())) return [];
  const base = siteUrl();
  const { products, categories } = await getCatalogue();
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/gear`, changeFrequency: "daily", priority: 0.9 },
    ...categories.map((c) => ({ url: `${base}/gear/${c.slug}`, changeFrequency: "daily" as const, priority: 0.8 })),
    ...products.filter((p) => !p.isDemo).map((p) => ({ url: `${base}/gear/${p.categorySlug}/${p.slug}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...["/terms", "/cancellation-policy", "/privacy"].map((path) => ({ url: `${base}${path}`, changeFrequency: "monthly" as const, priority: 0.2 })),
  ];
}
