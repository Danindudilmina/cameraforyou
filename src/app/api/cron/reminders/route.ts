import { timingSafeEqual } from "node:crypto";
import { runReminders } from "@/lib/messages/reminders";
import { deleteOldIdImages, emailNewErrors } from "@/lib/housekeeping";
import { clearOldAlertContacts } from "@/lib/alert-cleanup";

/**
 * Hourly reminders. Called by the host's scheduler with "Authorization: Bearer <CRON_SECRET>"
 * (the Netlify scheduled function netlify/functions/reminders.mts sends it), or by `npm run reminders`.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return new Response("Unauthorized", { status: 401 });
  const sent = await runReminders();
  const [idImagesDeleted, errors, alertContactsCleared] = await Promise.all([deleteOldIdImages(), emailNewErrors(), clearOldAlertContacts()]);
  return Response.json({ ok: true, sent, idImagesDeleted, errors, alertContactsCleared }, { headers: { "Cache-Control": "no-store" } });
}
