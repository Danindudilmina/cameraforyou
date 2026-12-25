// Proves the lock. Run: node --test scripts/audit/guard.test.mjs (LIVE_URL is given at run time, never saved).
import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanEnv, dbRef, problemWith } from "./guard.mjs";

const ref = "abcdefghijklmnopqrst";
const good = { NEXT_PUBLIC_SUPABASE_URL: `https://${ref}.supabase.co`, SUPABASE_DB_URL: `postgresql://postgres.${ref}:p%40w@aws-0-x.pooler.supabase.com:5432/postgres`, RESEND_API_KEY: "", PAYHERE_SANDBOX: "true", SITE_LIVE: "" };
const live = process.env.LIVE_URL;
const liveRef = live && new URL(live).hostname.split(".")[0];

test("a separate test project is allowed", () => assert.equal(problemWith(good), null));
test("the live project is refused", { skip: !live }, () => {
  assert.match(problemWith({ ...good, NEXT_PUBLIC_SUPABASE_URL: live }), /LIVE/);
  assert.match(problemWith({ ...good, SUPABASE_DB_URL: good.SUPABASE_DB_URL.replace(ref, liveRef) }), /LIVE/);
  assert.match(problemWith({ ...good, SUPABASE_DB_URL: `postgresql://postgres:x@db.${liveRef}.supabase.co:5432/postgres` }), /LIVE/);
});
test("mixed projects, odd addresses, email on and real payments are refused", () => {
  assert.ok(problemWith({ ...good, NEXT_PUBLIC_SUPABASE_URL: "https://zzzzzzzzzzzzzzzzzzzz.supabase.co" }));
  assert.ok(problemWith({ ...good, NEXT_PUBLIC_SUPABASE_URL: `https://${ref}.supabase.co.example.com` }));
  assert.ok(problemWith({ ...good, RESEND_API_KEY: "re_x" }));
  assert.ok(problemWith({ ...good, PAYHERE_SANDBOX: "false" }));
  assert.ok(problemWith({}));
  assert.equal(dbRef("postgresql://postgres:x@localhost:5432/postgres"), null);
});
test("keys already on the computer never reach the tests", () => {
  process.env.SUPABASE_SECRET_KEY = "leak";
  process.env.RESEND_API_KEY = "leak";
  assert.ok(!JSON.stringify(cleanEnv(good)).includes("leak"));
});
