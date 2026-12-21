/**
 * Netlify scheduled function: every hour it calls the reminders address (spec 10) with the secret.
 * Netlify runs scheduled functions on the published (production) site only. URL is set by Netlify.
 */
export default async function reminders() {
  const base = process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) {
    console.error("reminders: URL or CRON_SECRET is not set");
    return;
  }
  const res = await fetch(`${base}/api/cron/reminders`, { headers: { authorization: `Bearer ${secret}` } });
  console.log(`reminders: ${res.status}`);
}

export const config = { schedule: "@hourly" };
