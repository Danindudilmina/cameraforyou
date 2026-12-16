// Asks for the Supabase keys one at a time and writes them into .env.local.
// What you paste is shown as stars, so it never appears on screen.
// Usage: npm run keys
import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

const FILE = ".env.local";
if (!existsSync(FILE)) copyFileSync(".env.example", FILE);

function askHidden(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (chunk) => {
      chunk = chunk.replace(/\u001b\[[0-9;]*[A-Za-z~]/g, "").replace(/\u001b./g, "");
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          resolve(value.trim());
          return;
        }
        if (ch === "\u0003") {
          process.stdout.write("\nStopped. Nothing was saved.\n");
          process.exit(1);
        }
        if (ch === "\u007f" || ch === "\b") {
          if (value.length) {
            value = value.slice(0, -1);
            process.stdout.write("\b \b");
          }
          continue;
        }
        if (ch >= " ") {
          value += ch;
          process.stdout.write("*");
        }
      }
    };
    stdin.on("data", onData);
  });
}

async function askUntil(question, check) {
  for (;;) {
    const value = await askHidden(question);
    const problem = check(value);
    if (!problem) return value;
    console.log(`  That doesn't look right: ${problem} Please copy it again and paste.\n`);
  }
}

let text = readFileSync(FILE, "utf8");
const current = (key) => (text.match(new RegExp(`^${key}=(.*)$`, "m"))?.[1] ?? "").trim();
const already = (key) => {
  if (!current(key)) return false;
  console.log(`  ${key} is already filled in. Skipping.\n`);
  return true;
};

console.log("\nCamera For You: connect the database\n");
console.log("Paste each value and press Return. It will show as stars.\n");

const publishable = already("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") ? null : await askUntil(
  "1/3  Publishable key (starts with sb_publishable_): ",
  (v) => (v.startsWith("sb_publishable_") && v.length > 25 ? null : "it should start with sb_publishable_."),
);
if (publishable) console.log("  Got it.\n");

const secret = already("SUPABASE_SECRET_KEY") ? null : await askUntil(
  "2/3  Secret key (starts with sb_secret_): ",
  (v) => (v.startsWith("sb_secret_") && v.length > 20 ? null : "it should start with sb_secret_."),
);
if (secret) console.log("  Got it.\n");

// The database address is built from the project address, so only the password is needed.
let finalUrl = null;
if (!already("SUPABASE_DB_URL")) {
  const ref = new URL(current("NEXT_PUBLIC_SUPABASE_URL")).hostname.split(".")[0];
  const password = await askUntil("3/3  Your database password: ", (v) => {
    if (!v) return "it is empty.";
    if (/YOUR-|\[|\]/.test(v)) return "type the password itself, not the placeholder.";
    return null;
  });
  finalUrl = `postgresql://postgres:${encodeURIComponent(password)}@db.${ref}.supabase.co:5432/postgres`;
  console.log("  Got it.\n");
}

// Email (Resend). Optional: press Return to skip for now.
let resend = null;
if (!already("RESEND_API_KEY")) {
  resend = await askUntil("Email: Resend API key (starts with re_), or press Return to skip: ", (v) =>
    !v || (v.startsWith("re_") && v.length > 10) ? null : "it should start with re_.",
  );
  if (resend) console.log("  Got it.\n");
}

// Card payments (PayHere). Optional: press Return to skip until the merchant account is ready.
let payId = null;
let paySecret = null;
if (!already("PAYHERE_MERCHANT_ID")) {
  payId = await askUntil("Card payments: PayHere Merchant ID (numbers only), or press Return to skip: ", (v) =>
    !v || /^\d{4,12}$/.test(v) ? null : "it should be numbers only.",
  );
  if (payId) {
    paySecret = await askUntil("PayHere Merchant Secret for this website's domain: ", (v) => (v.length >= 8 ? null : "it looks too short."));
    console.log("  Got it.\n");
  }
}

const set = (key, value) => {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  text = re.test(text) ? text.replace(re, () => line) : `${text.trimEnd()}\n${line}\n`;
};
if (publishable) set("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", publishable);
if (secret) set("SUPABASE_SECRET_KEY", secret);
if (finalUrl) set("SUPABASE_DB_URL", finalUrl);
if (resend) {
  set("RESEND_API_KEY", resend);
  // Until the cameraforyou.lk domain is bought and verified in Resend, use Resend's test sender.
  // It only delivers to the email address the Resend account was made with.
  if (!current("EMAIL_FROM")) set("EMAIL_FROM", "Camera For You <onboarding@resend.dev>");
}
if (payId && paySecret) {
  set("PAYHERE_MERCHANT_ID", payId);
  set("PAYHERE_MERCHANT_SECRET", paySecret);
  // Test (sandbox) mode until the owner says the live account is approved.
  if (!current("PAYHERE_SANDBOX")) set("PAYHERE_SANDBOX", "true");
}
writeFileSync(FILE, text);

console.log("Saved. All done. You can close this tab and tell Claude \"done\".\n");
