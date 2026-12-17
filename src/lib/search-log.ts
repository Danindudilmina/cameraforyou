import "server-only";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getFeatures } from "@/lib/features";
import { cleanSearchWords } from "./search-words";

/**
 * Saves one search for Reports ("most searched but unavailable"), after the page is sent.
 * Only while Reports is switched on. Only the words, the dates and how many results: never a
 * name, phone, account or IP address. Rows are deleted after 12 months (daily job).
 */
export function logSearch(raw: string | undefined, dates: { start: string; end: string } | null, results: number, available: number | null): void {
  const words = raw ? cleanSearchWords(raw) : null;
  if (!words) return;
  const save = async () => {
    try {
      if (!(await getFeatures()).reports) return;
      await createAdminClient().from("search_log").insert({ words, pickup_on: dates?.start ?? null, return_on: dates?.end ?? null, results, available });
    } catch (e) {
      console.warn("Search not saved:", e);
    }
  };
  after(save);
}

/** Deletes saved searches older than 12 months. Run by the daily job. */
export async function pruneSearchLog(now = new Date()): Promise<void> {
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1);
  const { error } = await createAdminClient().from("search_log").delete().lt("created_at", cutoff.toISOString());
  if (error) console.warn("Old searches not deleted:", error.message);
}
