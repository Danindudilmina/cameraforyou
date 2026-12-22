import "server-only";
import { isPublicUrl, isTestNumber, waHoursOk, type WaBlock } from "./wa-rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { choose } from "@/i18n/fill";

/*
 * WhatsApp, level 1 (QR/WhatsApp add-on, part C): one-tap links. When a customer message goes out
 * by email, the same event is also queued here as a WhatsApp message for staff to open in WhatsApp
 * with one tap, only if the customer ticked "booking updates on WhatsApp".
 * Level 2 (automatic, Meta Cloud API) will send these same queued messages in this one place.
 * Never put ID images, full ID numbers, bank slips or login codes in these messages.
 */

/** wa.me link: the number in international form without "+" (0771234567 is stored as +94771234567). */
export function waLink(phoneE164: string, text: string): string {
  return `https://wa.me/${phoneE164.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

/**
 * A link is only put in a WhatsApp message when it is a proper secure web address (https on a real
 * domain). Before launch the site runs on http://192.168.x.x or localhost: links like that look like
 * phishing to WhatsApp's spam checks and don't open for customers anyway, so they are left out.
 */
export function waSafeLink(url: string | number | undefined): string {
  if (typeof url !== "string") return "";
  // Never a Wi-Fi or localhost link, even on the test site (audit 20 Dec 2026): demo numbers are
  // blocked, so such a link would only ever go to a real number, where it looks like spam.
  return isPublicUrl(url) ? url : "";
}

/** "Booking page: https://…", or nothing when there is no safe link. */
export function waLinkVars(url: string | number | undefined): { link: string; linkLine: string } {
  const link = waSafeLink(url);
  return { link, linkLine: link ? getMessages().emails.wa.linkLine.replace("{link}", link) : "" };
}

/*
 * Safety rules before staff open a one-tap WhatsApp (audit 20 Dec 2026, after the shop number was
 * restricted for "spam, automated or bulk messaging"):
 * - never to demo or test numbers (they look like real Sri Lankan mobiles and may belong to strangers);
 * - automatic messages only 8:00 am to 9:00 pm Colombo time;
 * - the shop never starts a chat: the customer messages first (customer-started chats are not reported as spam);
 * - old message text never carries an unsafe link.
 */
export { inSendingHours, isTestNumber, waHoursOk, WA_TEST_SITE, WA_FREE_AGAIN_HOURS, WA_CUSTOMER_FIRST, type WaBlock } from "./wa-rules";

/** True once this number has messaged us first, or we already chat with it. */
export async function waReady(phone: string): Promise<boolean> {
  const { count } = await createAdminClient().from("message_log").select("id", { count: "exact", head: true }).eq("channel", "whatsapp").eq("recipient", phone).in("status", ["opened", "sent"]);
  return (count ?? 0) > 0;
}

/** Takes unsafe links (home Wi-Fi, localhost, http) out of text saved before the link rule. */
export function waCleanBody(body: string): string {
  return body
    .replace(/(?:\s*[A-Z][A-Za-z ]{0,30}:)?\s*https?:\/\/\S+/g, (m) => {
      const url = m.match(/https?:\/\/\S+/)![0];
      return waSafeLink(url) ? m : "";
    })
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * Decides, for each phone, whether staff may open a WhatsApp to it now.
 * `automatic` messages (reminders, alerts) also respect sending hours; a staff reply does not.
 */
export async function waGuard(now = new Date()) {
  const db = createAdminClient();
  const { data: rows } = await db.from("message_log").select("recipient").eq("channel", "whatsapp").in("status", ["opened", "sent"]);
  // We write only to numbers that wrote to us first ("They messaged us") or that we already chat with.
  const known = new Set((rows ?? []).map((r) => r.recipient));
  const hours = waHoursOk(now);
  return {
    block(phone: string, o: { demo?: boolean; automatic?: boolean } = {}): WaBlock | null {
      if (o.demo || isTestNumber(phone)) return "demo";
      if (o.automatic && !hours) return "quiet";
      if (!known.has(phone)) return "notYet";
      return null;
    },
  };
}

/** Messages only worth sending while the booking is still at this step (checked again before opening). */
const STILL_NEEDED: Record<string, string[]> = {
  request_received: ["awaiting_review"],
  approved: ["awaiting_payment", "payment_review"],
  awaiting_payment: ["awaiting_payment", "payment_review"],
  slip_rejected: ["awaiting_payment"],
  slip_received: ["confirmed"],
  slip_not_matched: ["confirmed", "picked_up"],
  confirmed: ["confirmed"],
  reserved: ["confirmed"],
  pickup_tomorrow: ["confirmed"],
  picked_up: ["picked_up"],
  return_soon: ["picked_up"],
  overdue: ["picked_up"],
  part_return: ["picked_up", "returned"],
};

export function stillNeeded(template: string, bookingStatus: string | null): boolean {
  const ok = STILL_NEEDED[template];
  return !ok || !bookingStatus || ok.includes(bookingStatus);
}

/** The built-in WhatsApp wording, or the owner's edit from Settings → Messages. */
export async function waTemplate(template: string): Promise<string | null> {
  const builtIn = getMessages().emails.wa[template];
  if (!builtIn) return null;
  const { data } = await createAdminClient().from("settings").select("value").eq("key", "message_templates").maybeSingle();
  const edited = (data?.value as Record<string, { body?: string }> | null)?.[`wa_${template}`]?.body?.trim();
  return edited || builtIn;
}

/** Fills {placeholders}; lists that are one item per line in emails become comma lists. */
export function fillWa(text: string, vars: Record<string, string | number>): string {
  return choose(text, vars)
    .replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m))
    .replace(/\{(\w+)\}/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

const flat = (v: string | number) => (typeof v === "string" ? v.replace(/\s*\n\s*/g, ", ") : v);

/**
 * Queue the WhatsApp version of a customer message. Never throws (a message must never block a
 * booking step). The same message for the same booking is queued once, even if the step runs twice.
 */
export async function queueWhatsApp(m: { template: string; bookingId?: string | null; customerId?: string | null; vars?: Record<string, string | number>; resendOf?: string | null }): Promise<void> {
  try {
    if (!m.customerId || !m.bookingId || !m.vars || m.resendOf) return;
    const tpl = await waTemplate(m.template);
    if (!tpl) return;
    const db = createAdminClient();
    const { data: c } = await db.from("customers").select("phone, whatsapp_opt_in").eq("id", m.customerId).maybeSingle();
    if (!c?.whatsapp_opt_in || !c.phone) return;
    // First contact: a short hello instead of the full message (it reads less like bulk messaging,
    // and the customer learns our number). Every later message carries the details.
    const { count: before } = await db
      .from("message_log")
      .select("id", { count: "exact", head: true })
      .eq("channel", "whatsapp")
      .eq("recipient", c.phone)
      .in("status", ["queued", "opened", "sent"]);
    const first = !before;
    const vars = { ...Object.fromEntries(Object.entries(m.vars).map(([k, v]) => [k, k === "link" ? v : flat(v)])), ...waLinkVars(m.vars.link), reviewWa: "" };
    const full = fillWa(tpl, vars);
    const hello = fillWa(getMessages().emails.wa.firstHello, vars);
    const body = first ? hello : full;
    // One message per event: a step that runs twice must not add the full text after the hello.
    const { count } = await db
      .from("message_log")
      .select("id", { count: "exact", head: true })
      .eq("channel", "whatsapp")
      .eq("booking_id", m.bookingId)
      .eq("template", m.template)
      .in("body", [hello, full]);
    if (count) return;
    await db.from("message_log").insert({
      channel: "whatsapp",
      template: m.template,
      recipient: c.phone,
      booking_id: m.bookingId,
      customer_id: m.customerId,
      status: "queued",
      body,
    });
  } catch (e) {
    console.error("queueWhatsApp failed:", e instanceof Error ? e.message : e);
  }
}
