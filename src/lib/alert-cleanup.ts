import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/** How long after the dates have passed a "tell me when it's free" request keeps its contact details (owner, 25 Dec 2026). */
export const ALERT_CONTACT_DAYS = 30;
/** Stands in for the email: the database needs one contact on every row. Not an address, so nothing can be sent to it. */
export const REMOVED = "removed";

const DAY = 86_400_000;
const MINUTE = 60_000;

/**
 * Takes the phone and email off old "tell me when it's free" requests, and deletes the message that
 * was sent for them. The gear and dates stay, so "most wanted gear" in Reports keeps counting.
 * Run by the hourly job. A row that fails keeps its details and is tried again next time.
 */
export async function clearOldAlertContacts(now = new Date()): Promise<number> {
  const db = createAdminClient();
  const before = new Date(now.getTime() - ALERT_CONTACT_DAYS * DAY).toISOString().slice(0, 10);
  const { data, error } = await db
    .from("availability_alerts")
    .select("id, email, phone, notified_at")
    .lt("to_date", before)
    .or(`phone.not.is.null,email.neq.${REMOVED}`)
    .limit(200);
  if (error) {
    console.warn("Old alerts not read:", error.message);
    return 0;
  }
  let cleared = 0;
  for (const a of data ?? []) {
    // The message first: once the contact is gone from the alert it could not be found again.
    if (a.notified_at && !(await deleteItsMessage([a.email, a.phone], new Date(a.notified_at)))) continue;
    const { error: failed } = await db.from("availability_alerts").update({ email: REMOVED, phone: null, whatsapp: false, customer_id: null }).eq("id", a.id);
    if (failed) console.warn("Old alert not cleared:", failed.message);
    else cleared++;
  }
  return cleared;
}

/** Messages are written moments after notified_at. Booking messages have another template and are never touched. */
async function deleteItsMessage(contacts: (string | null)[], at: Date): Promise<boolean> {
  const to = contacts.filter((c): c is string => Boolean(c));
  const db = createAdminClient();
  const { data, error } = await db
    .from("message_log")
    .select("id")
    .eq("template", "free_again")
    .is("booking_id", null)
    .in("recipient", to)
    .gte("created_at", new Date(at.getTime() - MINUTE).toISOString())
    .lte("created_at", new Date(at.getTime() + 10 * MINUTE).toISOString());
  if (error) return false;
  const ids = (data ?? []).map((m) => m.id);
  if (!ids.length) return true;
  const resent = await db.from("message_log").delete().in("resend_of", ids);
  if (resent.error) return false;
  return !(await db.from("message_log").delete().in("id", ids)).error;
}
