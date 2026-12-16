import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabasePublicEnv } from "./env";

/**
 * Supabase client with the SECRET key. It ignores row-level security, so:
 * - use it only on the server, after checking who is asking (see src/lib/auth.ts);
 * - never pass its results to the browser without filtering.
 */
export function createAdminClient() {
  const { url } = supabasePublicEnv();
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is missing from .env.local");
  return createClient(url, secret, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
