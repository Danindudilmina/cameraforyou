import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { supabasePublicEnv } from "./env";

/**
 * Supabase client for server components, server actions and route handlers.
 * Acts as the signed-in person, so row-level security applies.
 */
export async function createClient() {
  // Read cookies first: this marks the page as per-visitor, so it is never built ahead of time.
  const cookieStore = await cookies();
  const { url, key } = supabasePublicEnv();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a server component: cookies are refreshed by src/proxy.ts instead.
        }
      },
    },
  });
}
