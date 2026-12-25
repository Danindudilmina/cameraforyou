// Reads the live rules, gear and prices (the owner allowed this) into audit-data/live-rules.json.
// Read only: it can only ask, never change. No customers, bookings, payments, staff or ID images.
// The bank account, serial numbers, purchase costs, notes and coupon codes are left out.
// Run from the main folder: node --env-file=.env.local ../cameraforyou-audit/scripts/audit/read-live.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
const TABLES = {
  settings: "key,value,confirmed",
  locations: "id,slug,name,kind,address,map_url,pickup_notes,active",
  categories: "id,slug,name,name_si,name_ta,sort_order,published",
  brands: "id,slug,name",
  products: "id,slug,category_id,brand_id,name,summary,description,mount,sensor,specs,in_box,shoot_types,search_terms,daily_price,discount_tiers,deposit,popular,published,archived_at,is_demo,works_with",
  product_images: "id,product_id,storage_path,alt,width,height,sort_order",
  units: "id,product_id,location_id,condition,active,archived_at,lost_at,is_demo",
  kits: "id,slug,name,description,daily_price,deposit,discount_tiers,published,archived_at,is_demo",
  kit_items: "kit_id,product_id,quantity",
  policy_versions: "kind,version,body_md,is_draft,published_at",
};
const out = {};
await Promise.all(
  Object.entries(TABLES).map(async ([t, cols]) => {
    const r = await fetch(`${base}/rest/v1/${t}?select=${cols}&limit=1000${t === "settings" ? "&key=neq.bank_account" : ""}`, { method: "GET", headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!r.ok) throw new Error(`${t}: ${r.status} ${(await r.text()).slice(0, 200)}`);
    out[t] = await r.json();
  }),
);
const dir = fileURLToPath(new URL("../../audit-data/", import.meta.url));
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}live-rules.json`, JSON.stringify(out, null, 1));
console.log(Object.entries(out).map(([t, r]) => `${t}: ${r.length}`).join("\n"));
