// Applies the database files in supabase/migrations to your Supabase project.
// Usage: npm run db:push   (reads SUPABASE_DB_URL from .env.local; never prints it)
import { spawnSync } from "node:child_process";

const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error("SUPABASE_DB_URL is missing from .env.local");
  process.exit(1);
}
const dryRun = process.argv.includes("--dry-run");
const args = ["supabase", "db", "push", `--remote=${url}`, "--yes", ...(dryRun ? ["--dry-run"] : [])];
const r = spawnSync("npx", args, { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });
const clean = (s) => (s ?? "").split(url).join("[database url]");
process.stdout.write(clean(r.stdout));
process.stderr.write(clean(r.stderr));
process.exit(r.status ?? 1);
