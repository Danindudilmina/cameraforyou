"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { waGuard, WA_CUSTOMER_FIRST } from "@/lib/messages/whatsapp";

/*
 * One-tap WhatsApp (level 1). Staff open the message in WhatsApp and send it from the business
 * phone. We can't know if they pressed send, so opening records "Opened in WhatsApp" and staff mark it "Sent".
 */

/**
 * A quick WhatsApp (Payment reminder, Pickup details…) opened from the booking page. Checked again on
 * the server (consent, demo, daily new-chat limit) and saved as sent, so it counts and shows in history.
 */
export async function logQuickWa(code: string, kind: string, label: string): Promise<{ ok: boolean }> {
  const me = await requireStaff();
  const db = createAdminClient();
  const { data: b } = await db.from("bookings").select("id, customers (id, phone, whatsapp_opt_in, is_demo)").eq("code", code).maybeSingle();
  const c = (Array.isArray(b?.customers) ? b?.customers[0] : b?.customers) as { id: string; phone: string; whatsapp_opt_in: boolean; is_demo: boolean } | null;
  if (!b || !c?.whatsapp_opt_in || !c.phone) return { ok: false };
  const guard = await waGuard();
  if (guard.block(c.phone, { demo: c.is_demo })) return { ok: false };
  const now = new Date().toISOString();
  await db.from("message_log").insert({ channel: "whatsapp", template: `quick_${kind}`, subject: label.slice(0, 80), recipient: c.phone, booking_id: b.id, customer_id: c.id, status: "sent", sent_by: me.userId, opened_at: now, body: null });
  revalidatePath(`/admin/bookings/${code}`);
  return { ok: true };
}

/** Staff saw this number's own WhatsApp message arrive: from now on we may reply with updates. */
export async function customerMessagedFirst(phone: string, code?: string): Promise<void> {
  const me = await requireStaff();
  const db = createAdminClient();
  const { count } = await db.from("message_log").select("id", { count: "exact", head: true }).eq("channel", "whatsapp").eq("recipient", phone).eq("template", WA_CUSTOMER_FIRST);
  if (!count) {
    const { data: c } = await db.from("customers").select("id").eq("phone", phone).maybeSingle();
    const { data: b } = code ? await db.from("bookings").select("id").eq("code", code).maybeSingle() : { data: null };
    await db.from("message_log").insert({ channel: "whatsapp", template: WA_CUSTOMER_FIRST, recipient: phone, customer_id: c?.id ?? null, booking_id: b?.id ?? null, status: "sent", sent_by: me.userId, body: null, subject: "Customer messaged us first" });
  }
  revalidatePath("/admin/today");
  if (code) revalidatePath(`/admin/bookings/${code}`);
}

async function whatsappRow(id: string) {
  const { data } = await createAdminClient().from("message_log").select("id, status, bookings (code)").eq("id", id).eq("channel", "whatsapp").maybeSingle();
  return data;
}

const codeOf = (r: { bookings: unknown }) => {
  const b = Array.isArray(r.bookings) ? r.bookings[0] : r.bookings;
  return (b as { code?: string } | null)?.code ?? "";
};

export async function markWaOpened(id: string): Promise<void> {
  const me = await requireStaff(["owner", "staff"]);
  const row = await whatsappRow(id);
  if (!row || row.status !== "queued") return;
  await createAdminClient().from("message_log").update({ status: "opened", sent_by: me.userId, opened_at: new Date().toISOString() }).eq("id", id).eq("status", "queued");
  revalidatePath(`/admin/bookings/${codeOf(row)}`);
  revalidatePath("/admin");
}

export async function markWaSent(id: string): Promise<void> {
  const me = await requireStaff(["owner", "staff"]);
  const row = await whatsappRow(id);
  if (!row || (row.status !== "queued" && row.status !== "opened")) return;
  const db = createAdminClient();
  await db.from("message_log").update({ status: "sent", sent_by: me.userId, error: null }).eq("id", id);
  // Sent without tapping Open (e.g. typed by hand): still counts as a chat opened today.
  await db.from("message_log").update({ opened_at: new Date().toISOString() }).eq("id", id).is("opened_at", null);
  revalidatePath(`/admin/bookings/${codeOf(row)}`);
  revalidatePath("/admin");
}

/** Not needed any more (e.g. already told them by phone). Kept in the log as skipped. */
export async function skipWa(id: string): Promise<void> {
  const me = await requireStaff(["owner", "staff"]);
  const row = await whatsappRow(id);
  if (!row || (row.status !== "queued" && row.status !== "opened")) return;
  await createAdminClient().from("message_log").update({ status: "failed", sent_by: me.userId, error: "Skipped by staff" }).eq("id", id);
  revalidatePath(`/admin/bookings/${codeOf(row)}`);
  revalidatePath("/admin");
}

/** The customer said STOP (or asked for no WhatsApp): switch it off. Email continues. */
export async function whatsappOff(customerId: string, code: string): Promise<void> {
  const me = await requireStaff(["owner", "staff"]);
  const db = createAdminClient();
  await db.from("customers").update({ whatsapp_opt_in: false, whatsapp_opt_out_at: new Date().toISOString() }).eq("id", customerId);
  await db
    .from("message_log")
    .update({ status: "failed", error: "Customer said STOP" })
    .eq("customer_id", customerId)
    .eq("channel", "whatsapp")
    .in("status", ["queued", "opened"]);
  await db.from("audit_log").insert({ actor_id: me.userId, action: "customer.whatsapp_off", entity: "customers", entity_id: customerId });
  revalidatePath(`/admin/bookings/${code}`);
  revalidatePath("/admin");
}
