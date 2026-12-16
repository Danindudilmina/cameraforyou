import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/booking/token";
import { isLive } from "@/lib/launch";

/** Closed to search engines until launch; then private pages stay out. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  if (!(await isLive())) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/q", "/account", "/checkout", "/cart", "/booking", "/saved", "/design", "/api"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
