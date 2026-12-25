// Safety lock for the audit. Every audit script gets its keys from here and nowhere else.
// It reads .env.test-db only, and refuses to continue if anything points at the live database.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const ENV_FILE = fileURLToPath(new URL("../../.env.test-db", import.meta.url));
// A fingerprint of the live project's address, so the address itself is not written here.
const LIVE = "66388ac34b04c25b44281fc5f3ce57f9c37ee4bbfc3bbe076917f4c77cb5a6ad";
const fingerprint = (ref) => createHash("sha256").update(ref).digest("hex");

/** The project name inside a Supabase address, or null. Only exact Supabase addresses are accepted. */
export function projectRef(url) {
  return /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/.exec(url ?? "")?.[1] ?? null;
}
export const isLive = (ref) => fingerprint(ref) === LIVE;

/** The project a database connection belongs to: in the host (direct) or in the user name (pooler). */
export function dbRef(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const direct = /^db\.([a-z0-9]{20})\.supabase\.co$/.exec(u.hostname)?.[1];
  if (direct) return direct;
  if (!/\.pooler\.supabase\.com$/.test(u.hostname)) return null;
  return /^postgres\.([a-z0-9]{20})$/.exec(decodeURIComponent(u.username))?.[1] ?? null;
}

/** Null when these values are safe to test with, otherwise the reason they are not. */
export function problemWith(env) {
  const ref = projectRef(env.NEXT_PUBLIC_SUPABASE_URL);
  if (!ref) return "the project address is missing or not a Supabase address.";
  if (isLive(ref)) return "this is the LIVE database.";
  const db = dbRef(env.SUPABASE_DB_URL);
  if (!db) return "the database connection is missing or not a Supabase connection.";
  if (isLive(db)) return "the database connection is the LIVE database.";
  if (db !== ref) return "the project address and the database connection belong to different projects.";
  if (env.RESEND_API_KEY) return "email sending must be off (RESEND_API_KEY must be empty).";
  if (env.PAYHERE_SANDBOX !== "true") return "PayHere must be in sandbox mode.";
  if (env.SITE_LIVE) return "SITE_LIVE must be empty.";
  return null;
}

export function readTestEnv() {
  if (!existsSync(ENV_FILE)) return null;
  return Object.fromEntries(
    readFileSync(ENV_FILE, "utf8")
      .split(/\r?\n/)
      .filter((l) => /^[A-Z_]+=/.test(l))
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
  );
}

const STRAY = [".env", ".env.local", ".env.development", ".env.development.local", ".env.production", ".env.production.local", ".env.test", ".env.test.local"];
/** Stops when the audit folder holds a keys file that Next.js would read by itself. */
export function noStrayKeys() {
  const stray = STRAY.find((f) => existsSync(fileURLToPath(new URL(`../../${f}`, import.meta.url))));
  if (!stray) return;
  console.error(`STOPPED: ${stray} must not be in the audit folder. Nothing was run.`);
  process.exit(2);
}

/** The test keys, or the program stops here. */
export function testEnv() {
  const env = readTestEnv();
  const problem = env ? problemWith(env) : "the test keys have not been entered yet.";
  // The audit folder must never hold the live keys, because Next.js would read them by itself.
  noStrayKeys();
  if (problem) {
    console.error(`STOPPED: ${problem} Nothing was run.`);
    process.exit(2);
  }
  return env;
}

/** This computer's own settings without any key or address of the site, plus the test keys. */
export function cleanEnv(env) {
  const base = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/SUPABASE|RESEND|PAYHERE|EMAIL_FROM|OWNER_|CRON_SECRET|BOOKING_LINK|SITE_|PEXELS|DATABASE_URL|^PG/i.test(k)));
  return { ...base, ...env };
}
