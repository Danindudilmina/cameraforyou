/**
 * Whether a "tell me when it's free" alert is still worth sending, and how (owner, 17 Dec 2026).
 * It follows the booking minimum notice: a customer we know (ID checked) can book up to 3 hours
 * before pickup, a new customer 24 hours. Too late to book online but more than the shorter notice
 * left: send "Message us on WhatsApp" instead of a booking link. Too late for both: don't send.
 */
export type AlertSend = "book" | "whatsapp" | null;

export function alertSend(hoursLeft: number, verified: boolean, notice: { verified: number; new: number }): AlertSend {
  if (hoursLeft < notice.verified) return null;
  if (verified || hoursLeft >= notice.new) return "book";
  return "whatsapp";
}
