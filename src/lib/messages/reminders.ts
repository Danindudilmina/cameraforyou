import "server-only";
import { pruneSearchLog } from "@/lib/search-log";
import { createAdminClient } from "@/lib/supabase/admin";
import { depositText, formatRs } from "@/lib/format";
import { siteUrl } from "@/lib/booking/token";
import { displayPhone } from "@/lib/booking/rules";
import { getBookingSettings } from "@/lib/booking/quote";
import { agreedLateRule, moneyState } from "@/lib/booking/counter";
import { facts, loadBooking } from "@/lib/booking/service";
import { ownerEmail, sendEmail } from "./send";
import { customerEmails, ownerEmails } from "./templates";
import { inReminderHours } from "./quiet";
import { checkFreeAlerts } from "@/lib/alerts";

/*
 * Scheduled reminders (spec 10), run every hour by the host's scheduler (netlify/functions/reminders.mts) or by
 * `npm run reminders`. Each message goes out once per booking: the message log is checked first.
 */

const HOUR = 3_600_000;

// A failed send (e.g. email not set up yet) doesn't count, so it is tried again next hour.
async function alreadySent(bookingId: string, template: string): Promise<boolean> {
  const { count } = await createAdminClient().from("message_log").select("id", { count: "exact", head: true }).eq("booking_id", bookingId).eq("template", template).neq("status", "failed");
  return (count ?? 0) > 0;
}

export async function runReminders(now = new Date()) {
  const db = createAdminClient();
  const settings = await getBookingSettings();
  const sent: Record<string, number> = { pickup_tomorrow: 0, return_soon: 0, overdue: 0, owner_overdue: 0, owner_next_affected: 0 };
  const adminLink = (code: string) => `${siteUrl()}/admin/bookings/${code}`;
  // Customer reminders only 8:00 am to 9:00 pm Colombo; owner alerts any time.
  const daytime = inReminderHours(now);
  // Saved searches are kept for 12 months only.
  await pruneSearchLog(now);

  // Pickup tomorrow: about 24 hours before (not for bookings made at the last minute).
  const { data: pickups } = await db
    .from("bookings")
    .select("id, code, created_at, pickup_at")
    .eq("status", "confirmed")
    .gt("pickup_at", now.toISOString())
    .lte("pickup_at", new Date(now.getTime() + 24 * HOUR).toISOString());
  for (const r of daytime ? (pickups ?? []) : []) {
    if (new Date(r.pickup_at).getTime() - new Date(r.created_at).getTime() < 24 * HOUR) continue;
    if (await alreadySent(r.id, "pickup_tomorrow")) continue;
    const b = await loadBooking(r.code);
    if (!b) continue;
    const m = moneyState(b.rentalFee, b.payments);
    await sendEmail({ ...customerEmails.pickupTomorrow(facts(b), { deposit: depositText(b.depositTotal), balance: formatRs(m.rentalOwed) }), template: "pickup_tomorrow", to: b.customer.email, bookingId: b.id, customerId: b.customer.id });
    sent.pickup_tomorrow++;
  }

  // Return in 3 hours.
  const { data: soon } = await db
    .from("bookings")
    .select("id, code")
    .eq("status", "picked_up")
    .gt("return_at", now.toISOString())
    .lte("return_at", new Date(now.getTime() + 3 * HOUR).toISOString());
  for (const r of daytime ? (soon ?? []) : []) {
    if (await alreadySent(r.id, "return_soon")) continue;
    const b = await loadBooking(r.code);
    if (!b) continue;
    await sendEmail({ ...customerEmails.returnSoon(facts(b)), template: "return_soon", to: b.customer.email, bookingId: b.id, customerId: b.customer.id });
    sent.return_soon++;
  }

  // Overdue after the grace period: the customer and the owner, once.
  const { data: late } = await db
    .from("bookings")
    .select("id, code")
    .eq("status", "picked_up")
    .lt("return_at", new Date(now.getTime() - settings.graceHours * HOUR).toISOString());
  for (const r of late ?? []) {
    const b = await loadBooking(r.code);
    if (!b) continue;
    if (daytime && !(await alreadySent(r.id, "overdue"))) {
      await sendEmail({ ...customerEmails.overdue(facts(b), { late: agreedLateRule(b.priceSnapshot, settings.lateFeeOn) === "off" ? "" : "yes" }), template: "overdue", to: b.customer.email, bookingId: b.id, customerId: b.customer.id });
      sent.overdue++;
    }
    if (!(await alreadySent(r.id, "owner_overdue"))) {
      await sendEmail({ ...ownerEmails.overdue({ ...facts(b), link: adminLink(b.code) }, { customer: b.customer.fullName, phone: displayPhone(b.customer.phone) }), template: "owner_overdue", to: ownerEmail(), bookingId: b.id });
      sent.owner_overdue++;
    }
  }

  // Overdue gear kept unavailable; alert the owner when the next booking needs the same unit.
  const { data: blocked } = await db.rpc("extend_overdue");
  for (const x of (blocked ?? []) as { booking_code: string; blocked_by: string }[]) {
    const b = await loadBooking(x.booking_code);
    if (!b) continue;
    const template = `owner_next_affected:${x.blocked_by}`;
    if (await alreadySent(b.id, template)) continue;
    await sendEmail({ ...ownerEmails.nextAffected({ ...facts(b), link: adminLink(b.code) }, { customer: b.customer.fullName, next: x.blocked_by }), template, to: ownerEmail(), bookingId: b.id });
    sent.owner_next_affected++;
  }
  // Safety net for "tell me when it's free" (e.g. bookings that ran out of time on their own).
  sent.free_again = await checkFreeAlerts();
  return sent;
}
