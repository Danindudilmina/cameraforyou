import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { business } from "@/config/business";
import { queueWhatsApp } from "./whatsapp";

/*
 * All outgoing messages go through here (spec section 10), so the WhatsApp Business API can be
 * added later in one place. Every message is written to message_log with its result.
 * Sending never throws: a failed email must never undo a booking.
 */

export type Email = {
  template: string;
  /** null: the customer gave no email (WhatsApp only). The message is logged as not sent, so staff see it. */
  to: string | null;
  subject: string;
  /** Plain text body. Paragraphs separated by blank lines; a line "Button: Label | URL" becomes a button. */
  text: string;
  bookingId?: string | null;
  customerId?: string | null;
  /** Leave the body out of logs (login codes). */
  sensitive?: boolean;
  /** The values filled into the wording; used again when the owner has edited this template. */
  vars?: Record<string, string | number>;
  attachments?: { filename: string; content: Uint8Array }[];
  /** The log entry this message sends again. */
  resendOf?: string | null;
};

/** Wording the owner edited in Settings → Messages (empty = built-in wording). */
async function edited(template: string): Promise<{ subject: string; body: string } | null> {
  const { data } = await createAdminClient().from("settings").select("value").eq("key", "message_templates").maybeSingle();
  const t = (data?.value as Record<string, { subject?: string; body?: string }> | null)?.[template];
  return t?.subject?.trim() && t?.body?.trim() ? { subject: t.subject, body: t.body } : null;
}

const fillVars = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export function ownerEmail(): string {
  return process.env.OWNER_EMAIL || business.email;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Simple, light email in the brand: black header line, magenta button, no images needed. */
function toHtml(text: string): string {
  const blocks = text.split(/\n{2,}/).map((block) => {
    const button = /^Button: (.+?) \| (https?:\/\/\S+)$/.exec(block.trim());
    if (button) {
      return `<p style="margin:24px 0"><a href="${esc(button[2])}" style="background:#BF3C7E;color:#ffffff;text-decoration:none;font-weight:600;padding:14px 20px;border-radius:8px;display:inline-block">${esc(button[1])}</a></p>`;
    }
    return `<p style="margin:0 0 16px">${esc(block).replace(/\n/g, "<br>")}</p>`;
  });
  return `<!doctype html><html><body style="margin:0;background:#FAF8F9;font-family:Inter,Arial,sans-serif;color:#141414;font-size:16px;line-height:1.5">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
<p style="margin:0 0 24px;font-size:20px"><span style="color:#141414">camera</span><span style="color:#A52F6B">foryou.</span></p>
${blocks.join("\n")}
<p style="margin:32px 0 0;color:#5C565A;font-size:14px">${esc(business.name)}, ${esc(business.area)}. WhatsApp ${esc(business.phoneDisplay)}</p>
</div></body></html>`;
}

function toPlain(text: string): string {
  return text.replace(/^Button: (.+?) \| (\S+)$/gm, "$1: $2");
}

export async function sendEmail(original: Email): Promise<{ ok: boolean; error?: string }> {
  const db = createAdminClient();
  let m = original;
  if (m.vars && !m.sensitive) {
    const t = await edited(m.template);
    if (t) m = { ...m, subject: fillVars(t.subject, m.vars), text: fillVars(t.body, m.vars) };
  }
  // The WhatsApp version for staff to send with one tap (customers who agreed only).
  await queueWhatsApp(original);
  if (!m.to) {
    await db.from("message_log").insert({
      channel: "email",
      template: m.template,
      recipient: "(no email)",
      subject: m.subject,
      booking_id: m.bookingId ?? null,
      customer_id: m.customerId ?? null,
      status: "failed",
      error: "Customer gave no email. Message them on WhatsApp.",
      body: m.sensitive ? null : m.text,
      resend_of: m.resendOf ?? null,
    });
    return { ok: false, error: "no email" };
  }
  const to = m.to;
  const { data: log } = await db
    .from("message_log")
    .insert({
      channel: "email",
      template: m.template,
      recipient: m.to,
      subject: m.subject,
      booking_id: m.bookingId ?? null,
      customer_id: m.customerId ?? null,
      status: "queued",
      body: m.sensitive ? null : m.text,
      resend_of: m.resendOf ?? null,
    })
    .select("id")
    .single();

  const finish = async (status: "sent" | "failed", error?: string, providerId?: string) => {
    if (log) await db.from("message_log").update({ status, error: error ?? null, provider_id: providerId ?? null }).eq("id", log.id);
    return { ok: status === "sent", error };
  };

  if (!emailConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`\n[email not set up: not sent] To ${m.to}\nSubject: ${m.subject}\n${m.sensitive ? "(body hidden)" : toPlain(m.text)}\n`);
    }
    return finish("failed", "Email is not set up (RESEND_API_KEY / EMAIL_FROM missing)");
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [to],
        reply_to: business.email,
        subject: m.subject,
        text: toPlain(m.text),
        html: toHtml(m.text),
        ...(m.attachments?.length ? { attachments: m.attachments.map((a) => ({ filename: a.filename, content: Buffer.from(a.content).toString("base64") })) } : {}),
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) return finish("failed", body.message ?? `HTTP ${res.status}`);
    return finish("sent", undefined, body.id);
  } catch (e) {
    return finish("failed", e instanceof Error ? e.message : "unknown error");
  }
}
