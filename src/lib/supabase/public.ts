import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabasePublicEnv } from "./env";

/**
 * Supabase as an anonymous visitor, with no cookies: for public catalogue data that can be cached
 * and shared by everyone. Row-level security limits it to published gear.
 */
export function createPublicClient() {
  const { url, key } = supabasePublicEnv();
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

/** Public web address of a product photo in the "product-images" bucket. */
export function productImageUrl(path: string): string {
  const { url } = supabasePublicEnv();
  return `${url}/storage/v1/object/public/product-images/${path.split("/").map(encodeURIComponent).join("/")}`;
}
