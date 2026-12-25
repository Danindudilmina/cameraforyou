// Asks for the TEST database keys and saves them in .env.test-db (never .env.local).
// Keys are shown as stars. The live database is refused.
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { dbRef, ENV_FILE, isLive, problemWith, projectRef } from "./guard.mjs";

function ask(question, hidden) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (chunk) => {
      for (const ch of chunk.replace(/\u001b\[[0-9;]*[A-Za-z~]/g, "").replace(/\u001b./g, "")) {
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          return resolve(value.trim());
        }
        if (ch === "\u0003") {
          process.stdout.write("\nStopped. Nothing was saved.\n");
          process.exit(1);
        }
        if (ch === "\u007f" || ch === "\b") {
          if (value) {
            value = value.slice(0, -1);
            process.stdout.write("\b \b");
          }
        } else if (ch >= " ") {
          value += ch;
          process.stdout.write(hidden ? "*" : ch);
        }
      }
    };
    stdin.on("data", onData);
  });
}
async function askUntil(question, hidden, check) {
  for (;;) {
    const v = await ask(question, hidden);
    const problem = check(v);
    if (!problem) return v;
    console.log(`  Not saved: ${problem}\n`);
  }
}

console.log("\nCamera For You: connect the TEST database (cameraforyou-test)\n");
const url = (await askUntil("1/5  Project URL (https://....supabase.co): ", false, (v) => {
  const ref = projectRef(v);
  if (!ref) return "it should look like https://abcdefghijklmnopqrst.supabase.co";
  return isLive(ref) ? "this is your LIVE project. Open cameraforyou-test in Supabase and copy from there." : null;
})).replace(/\/$/, "");
const publishable = await askUntil("2/5  Publishable key (starts with sb_publishable_): ", true, (v) => (/^sb_publishable_.{10,}$/.test(v) ? null : "it should start with sb_publishable_"));
const secret = await askUntil("3/5  Secret key (starts with sb_secret_): ", true, (v) => (/^sb_secret_.{10,}$/.test(v) ? null : "it should start with sb_secret_"));
const pooler = await askUntil("4/5  Session pooler connection string (starts with postgresql://): ", false, (v) => {
  // Any password in the pasted text is replaced in step 5.
  const ref = dbRef(v.replace(/:\[[^\]]*\]@/, ":x@"));
  if (!ref) return "copy the Session pooler one. It should start with postgresql://postgres.";
  return ref === projectRef(url) ? null : "it belongs to a different project from step 1.";
});
const password = await askUntil("5/5  Database password of the test project: ", true, (v) => (v && !/^\[.*\]$/.test(v) ? null : "type the password itself."));
const db = new URL(pooler.replace(/:\[[^\]]*\]@/, ":x@"));
db.password = encodeURIComponent(password);

const env = {
  NEXT_PUBLIC_SITE_URL: "http://localhost:3100",
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishable,
  SUPABASE_SECRET_KEY: secret,
  SUPABASE_DB_URL: db.href,
  // Empty on purpose: no email leaves the test site.
  RESEND_API_KEY: "",
  EMAIL_FROM: "",
  OWNER_EMAIL: "owner@example.invalid",
  OWNER_SETUP_CODE: randomBytes(18).toString("hex"),
  BOOKING_LINK_SECRET: randomBytes(32).toString("hex"),
  CRON_SECRET: randomBytes(24).toString("hex"),
  PAYHERE_MERCHANT_ID: "",
  PAYHERE_MERCHANT_SECRET: "",
  PAYHERE_SANDBOX: "true",
  SITE_LIVE: "",
};
const problem = problemWith(env);
if (problem) {
  console.log(`\nNot saved: ${problem}\n`);
  process.exit(1);
}
writeFileSync(ENV_FILE, `# TEST database only. Never put live keys here.\n${Object.entries(env).map(([k, v]) => `${k}=${v}`).join("\n")}\n`);
console.log('\nSaved. The live site and .env.local were not touched. Tell Claude "done".\n');
