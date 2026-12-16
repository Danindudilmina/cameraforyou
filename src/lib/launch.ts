import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { CATALOGUE_TAG, SETTINGS_TAG } from "@/lib/catalogue/data";
import { POLICIES_TAG } from "@/lib/policies";
import { payhereConfig } from "@/lib/payments/payhere";
import vercelConfig from "../../vercel.json";

/** Vercel Hobby (free) only allows a daily cron; launch needs the hourly one back (Vercel Pro). */
const remindersHourly = vercelConfig.crons.some((c) => c.path === "/api/cron/reminders" && c.schedule === "0 * * * *");

/*
 * Spec section 15. The site is shown to search engines only when the owner has switched it live
 * (SITE_LIVE=true on the host) AND no demo data is left.
 */

export type LaunchCheck = { id: string; ok: boolean; owner: boolean };

async function demoCount(): Promise<number> {
  const db = createAdminClient();
  const counts = await Promise.all(
    (["products", "units", "bookings", "customers", "kits"] as const).map((t) => db.from(t).select("id", { count: "exact", head: true }).eq("is_demo", true)),
  );
  return counts.reduce((n, c) => n + (c.count ?? 0), 0);
}

/** True when search engines may index the site. */
export async function isLive(): Promise<boolean> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  cacheLife("minutes");
  if (process.env.SITE_LIVE !== "true" || !isSupabaseConfigured() || !process.env.SUPABASE_SECRET_KEY) return false;
  return (await demoCount()) === 0;
}

export async function launchChecks(): Promise<LaunchCheck[]> {
  "use cache";
  cacheTag(CATALOGUE_TAG, SETTINGS_TAG, POLICIES_TAG);
  cacheLife("minutes");
  const db = createAdminClient();
  const [demo, { data: settings }, { data: policies }, { count: realUnits }] = await Promise.all([
    demoCount(),
    db.from("settings").select("key, value, confirmed").not("key", "in", "(features,finder_rules)"),
    db.from("policy_versions").select("kind, is_draft, version").not("published_at", "is", null).order("version", { ascending: false }),
    db.from("units").select("id", { count: "exact", head: true }).eq("is_demo", false).eq("active", true).is("archived_at", null),
  ]);
  const bank = (settings ?? []).find((s) => s.key === "bank_details")?.value as { account_number?: string } | undefined;
  const payOn = (settings ?? []).find((s) => s.key === "payhere_enabled")?.value === true;
  const latest = (k: string) => (policies ?? []).find((p) => p.kind === k);
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const from = process.env.EMAIL_FROM ?? "";
  return [
    { id: "domain", ok: site.startsWith("https://") && site.includes("cameraforyou.lk"), owner: true },
    { id: "email", ok: Boolean(process.env.RESEND_API_KEY) && from.includes("cameraforyou.lk"), owner: true },
    { id: "gear", ok: (realUnits ?? 0) > 0, owner: true },
    { id: "demo", ok: demo === 0, owner: true },
    { id: "rules", ok: (settings ?? []).length > 0 && (settings ?? []).every((s) => s.confirmed), owner: true },
    { id: "bank", ok: Boolean(bank?.account_number), owner: true },
    { id: "lawyer", ok: ["rental_terms", "privacy", "cancellation"].every((k) => latest(k) && !latest(k)!.is_draft), owner: true },
    { id: "cron", ok: Boolean(process.env.CRON_SECRET) && remindersHourly, owner: false },
    { id: "payhere", ok: !payOn || (payhereConfig() !== null && process.env.PAYHERE_SANDBOX === "false"), owner: true },
    { id: "live", ok: process.env.SITE_LIVE === "true", owner: true },
  ];
}
