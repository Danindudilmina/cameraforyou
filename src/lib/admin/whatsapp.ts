import "server-only";
import { getMessages } from "@/i18n";
import { depositText, formatDayTime, formatRs } from "@/lib/format";
import { bookingUrl } from "@/lib/booking/token";
import { itemLines, partText, type BookingView } from "@/lib/booking/service";
import { fillWa, waLink, waLinkVars } from "@/lib/messages/whatsapp";

export { waLink };

/*
 * One-tap WhatsApp links (spec 10): the admin taps, WhatsApp opens with the message written.
 * All WhatsApp wording lives here and in the language file, so the official WhatsApp Business
 * API can replace these links later in one place.
 */

export type WaKind = "pay" | "pickup" | "return" | "overdue" | "depositBack";


export function waMessage(kind: WaKind, b: BookingView, extra: { amount?: number } = {}): string {
  const t = getMessages().admin.wa;
  const name = b.customer.fullName.split(" ")[0] || b.customer.fullName;
  const items = itemLines(b).join(", ");
  const vars = {
    name,
    code: b.code,
    items,
    place: b.location.name,
    deposit: depositText(b.depositTotal),
    part: partText(b),
    amount: formatRs(extra.amount ?? b.advance),
    deadline: b.paymentDueAt ? formatDayTime(new Date(b.paymentDueAt)) : "",
    ...waLinkVars(bookingUrl(b.code, b.id)),
    when: formatDayTime(new Date(kind === "pickup" ? b.pickupAt : b.returnAt)),
  };
  return fillWa(t[kind], vars);
}

/** The WhatsApp messages that make sense for this booking right now. */
export function waChoices(b: BookingView, now = new Date(), owedBack = 0): { kind: WaKind; label: string; href: string }[] {
  const t = getMessages().admin.wa;
  const kinds: WaKind[] = [];
  if (b.status === "awaiting_payment") kinds.push("pay");
  if (b.status === "confirmed") kinds.push("pickup");
  if (b.status === "picked_up") kinds.push(new Date(b.returnAt) < now ? "overdue" : "return");
  const depositBack = b.payments.filter((p) => p.kind === "deposit_out" && p.status === "confirmed").reduce((n, p) => n + p.amount, 0);
  // Only when a deposit really went back (none when deposits are switched off).
  if ((b.status === "returned" || b.status === "closed") && owedBack === 0 && depositBack > 0) kinds.push("depositBack");
  return kinds.map((k) => ({ kind: k, label: t.choose[k], href: waLink(b.customer.phone, waMessage(k, b, k === "depositBack" ? { amount: depositBack } : {})) }));
}
