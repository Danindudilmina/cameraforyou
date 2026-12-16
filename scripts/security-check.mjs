// Spec 13 security check. Usage: npm run test:security (after npm run build).
// 1. Every table in the migrations has row-level security switched on.
// 2. With the public key (what any visitor has), private tables return nothing and can't be written.
// 3. Only the product-images storage bucket is public.
// 4. No secret appears in the files sent to browsers.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};

// 1. RLS on every table
const sql = readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).map((f) => readFileSync(join("supabase/migrations", f), "utf8")).join("\n");
const tables = [...sql.matchAll(/create table (?:if not exists )?public\.(\w+)/g)].map((m) => m[1]);
const noRls = tables.filter((t) => !new RegExp(`alter table public\\.${t} enable row level security`).test(sql));
check(noRls.length === 0, `row-level security on all ${tables.length} tables${noRls.length ? ` (missing: ${noRls.join(", ")})` : ""}`);

// 2. What a visitor can read and write
const anon = createClient(url, anonKey, { auth: { persistSession: false } });
const PRIVATE = ["customers", "identity_documents", "bookings", "booking_items", "unit_reservations", "payments", "handovers", "handover_photos", "damage_reports", "maintenance", "message_log", "audit_log", "error_log", "extension_requests", "booking_events", "profiles", "coupons", "availability_alerts", "unit_labels", "scan_events"];
const readable = [];
for (const t of PRIVATE.filter((t) => tables.includes(t))) {
  const { data } = await anon.from(t).select("*").limit(1);
  if (data?.length) readable.push(t);
}
check(readable.length === 0, `visitors can't read private tables${readable.length ? ` (readable: ${readable.join(", ")})` : ""}`);
const { data: settingsRows } = await anon.from("settings").select("key");
check(!(settingsRows ?? []).some((r) => r.key === "bank_details"), "visitors can't read bank details from settings directly");
const w1 = await anon.from("payments").insert({ kind: "advance", method: "cash", amount: 1, status: "confirmed" });
const w2 = await anon.from("bookings").update({ status: "confirmed" }).neq("code", "");
const w3 = await anon.rpc("move_booking", { p_booking: "00000000-0000-0000-0000-000000000000", p_to: "confirmed" });
check(Boolean(w1.error) && Boolean(w3.error) && !(w2.data?.length), "visitors can't write payments, change bookings or call admin functions");

// 3. Storage buckets
const admin = createClient(url, secretKey, { auth: { persistSession: false } });
const { data: buckets } = await admin.storage.listBuckets();
const pub = (buckets ?? []).filter((b) => b.public).map((b) => b.id);
check(pub.length === 1 && pub[0] === "product-images", `only product images are public (public buckets: ${pub.join(", ") || "none"})`);

// 4. Secrets in browser files
const secrets = ["SUPABASE_SECRET_KEY", "SUPABASE_DB_URL", "RESEND_API_KEY", "CRON_SECRET", "BOOKING_LINK_SECRET", "OWNER_SETUP_CODE", "PAYHERE_MERCHANT_SECRET"]
  .map((k) => process.env[k])
  .filter((v) => v && v.length >= 8);
const dir = ".next/static";
if (!existsSync(dir)) check(false, "browser files exist (run npm run build first)");
else {
  const files = [];
  const walk = (d) => readdirSync(d).forEach((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : files.push(join(d, f))));
  walk(dir);
  const leaks = files.filter((f) => {
    const text = readFileSync(f, "latin1");
    return /sb_secret_[A-Za-z0-9_-]{10,}/.test(text) || secrets.some((s) => text.includes(s));
  });
  check(leaks.length === 0, `no secrets in ${files.length} browser files`);
}

console.log(failed ? `FAIL: ${failed} problem(s).` : "PASS: security check.");
process.exit(failed ? 1 : 0);
