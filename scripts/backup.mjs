// Copies every database table to backups/<date-time>/<table>.json on this computer.
// An extra safety copy next to Supabase's own backups (Pro plan). It contains personal data:
// keep the folder private and never commit it (it is git-ignored). ID images and other files in
// storage are not included (ID images are deleted after 90 days by design).
// Usage: npm run backup
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const sql = readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).map((f) => readFileSync(join("supabase/migrations", f), "utf8")).join("\n");
const tables = [...new Set([...sql.matchAll(/create table (?:if not exists )?public\.(\w+)/g)].map((m) => m[1]))];
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const dir = join("backups", stamp);
mkdirSync(dir, { recursive: true });
let total = 0;
for (const t of tables) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(t).select("*").range(from, from + 999);
    if (error) {
      console.error(`${t}: ${error.message}`);
      process.exit(1);
    }
    rows.push(...data);
    if (data.length < 1000) break;
  }
  writeFileSync(join(dir, `${t}.json`), JSON.stringify(rows));
  total += rows.length;
}
writeFileSync(join(dir, "README.txt"), `Camera For You database copy, ${stamp} UTC.\n${tables.length} tables, ${total} rows.\nPrivate: contains customer details. Do not share.\n`);
console.log(`Saved ${tables.length} tables (${total} rows) to ${dir}`);
