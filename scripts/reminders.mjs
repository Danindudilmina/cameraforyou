// Runs the hourly reminders once against the local site (npm run dev must be running).
const url = process.env.REMINDERS_URL ?? "http://localhost:3000/api/cron/reminders";
if (!process.env.CRON_SECRET) {
  console.error("CRON_SECRET is missing from .env.local");
  process.exit(1);
}
const res = await fetch(url, { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
console.log(res.status, await res.text());
process.exit(res.ok ? 0 : 1);
