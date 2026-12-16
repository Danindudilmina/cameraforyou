import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.slice(0, n) : null);
/** Paths only: query strings can hold private booking tokens. */
export const cleanPath = (p: unknown) => (typeof p === "string" ? p.split("?")[0].split("#")[0].slice(0, 300) : null);

export async function logError(e: { source: "server" | "browser"; message: unknown; digest?: unknown; path?: unknown; context?: unknown; userAgent?: unknown }) {
  try {
    await createAdminClient()
      .from("error_log")
      .insert({
        source: e.source,
        message: clip(e.message, 1000) || "Unknown error",
        digest: clip(e.digest, 100),
        path: cleanPath(e.path),
        context: clip(e.context, 200),
        user_agent: clip(e.userAgent, 300),
      });
  } catch {
    // Logging must never break the page.
  }
}
