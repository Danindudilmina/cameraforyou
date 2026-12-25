// Builds the TEST database: the same tables as live, then the copied rules, gear and prices.
// Usage: node scripts/audit/setup.mjs
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { cleanEnv, testEnv } from "./guard.mjs";

const env = testEnv();
const root = fileURLToPath(new URL("../../", import.meta.url));
const url = env.SUPABASE_DB_URL;
const push = spawnSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "db", "push", `--remote=${url}`, "--yes"], { cwd: root, env: cleanEnv(env), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const hide = (s) => (s ?? "").split(url).join("[test database]").split(decodeURIComponent(new URL(url).password)).join("[password]");
process.stdout.write(hide(push.stdout));
process.stderr.write(hide(push.stderr));
if (push.status !== 0) process.exit(1);

const data = JSON.parse(readFileSync(`${root}audit-data/live-rules.json`, "utf8"));
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = async (what, q) => {
  const { error } = await q;
  if (error) throw new Error(`${what}: ${error.message}`);
};
// The table files add their own places and gear groups. Swap them for the live ones, so the numbers match.
const { count } = await db.from("bookings").select("id", { count: "exact", head: true });
if (count) throw new Error("The test database already has bookings. Setup only fills a new one.");
for (const t of ["kit_items"]) await must(t, db.from(t).delete().not("kit_id", "is", null));
for (const t of ["kits", "units", "product_images", "products", "brands", "categories", "locations"]) await must(t, db.from(t).delete().not("id", "is", null));
for (const t of ["locations", "categories", "brands", "products", "product_images", "kits", "kit_items"]) if (data[t].length) await must(t, db.from(t).insert(data[t]));
await must("units", db.from("units").insert(data.units.map((u, i) => ({ ...u, serial_number: `TEST-${String(i + 1).padStart(4, "0")}` }))));
await must("settings", db.from("settings").upsert(data.settings));
await must("bank_details", db.from("settings").upsert({ key: "bank_details", value: { bank: "Test Bank", branch: "Test", account_name: "TEST ONLY", account_number: "0000000000" }, confirmed: true }));
await must("policy_versions", db.from("policy_versions").upsert(data.policy_versions, { onConflict: "kind,version" }));
console.log("Test database ready.");
