/*
 * Saved searches against the real database: only words, dates and result counts are saved,
 * only while Reports is on, contact details are stripped, and rows older than 12 months go.
 * Run: npm run test:scan
 */
import { afterAll, describe, expect, it, vi } from "vitest";

let reportsOn = true;
const pending: Promise<unknown>[] = [];
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (fn: () => Promise<unknown>) => pending.push(fn()) }));
vi.mock("@/lib/features", () => ({ getFeatures: async () => ({ reports: reportsOn }) }));

const { logSearch, pruneSearchLog } = await import("./search-log");
const { createAdminClient } = await import("@/lib/supabase/admin");
const db = createAdminClient();
const tag = `zzqtest${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;

afterAll(async () => {
  await db.from("search_log").delete().like("words", `${tag}%`);
});

describe("saved searches", () => {
  it("saves only the words (contact details removed), dates and counts", async () => {
    logSearch(`${tag} drone 0771234567`, { start: "2027-01-02", end: "2027-01-04" }, 0, 0);
    await Promise.all(pending);
    const { data } = await db.from("search_log").select("*").like("words", `${tag}%`);
    expect(data).toHaveLength(1);
    expect(Object.keys(data![0]).sort()).toEqual(["available", "created_at", "id", "pickup_on", "results", "return_on", "words"]);
    expect(data![0]).toMatchObject({ words: `${tag} drone`, pickup_on: "2027-01-02", return_on: "2027-01-04", results: 0, available: 0 });
  });

  it("saves nothing while Reports is off", async () => {
    reportsOn = false;
    logSearch(`${tag} off`, null, 3, null);
    await Promise.all(pending);
    const { count } = await db.from("search_log").select("id", { count: "exact", head: true }).eq("words", `${tag} off`);
    expect(count).toBe(0);
    reportsOn = true;
  });

  it("deletes searches older than 12 months", async () => {
    const old = new Date(Date.now() - 370 * 86_400_000).toISOString();
    await db.from("search_log").insert({ words: `${tag} old`, results: 1, available: null, created_at: old });
    await pruneSearchLog();
    const { count } = await db.from("search_log").select("id", { count: "exact", head: true }).eq("words", `${tag} old`);
    expect(count).toBe(0);
  });
});
