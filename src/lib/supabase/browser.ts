"use client";

import { createBrowserClient } from "@supabase/ssr";
import { supabasePublicEnv } from "./env";

/** Supabase client in the browser (used for the two-step verification screens). */
export function createClient() {
  const { url, key } = supabasePublicEnv();
  return createBrowserClient(url, key);
}
