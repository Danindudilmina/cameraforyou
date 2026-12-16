import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/booking/token";
import { ownerEmail, sendEmail } from "@/lib/messages/send";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";

const DAY = 86_400_000;
const ENDED = ["closed", "cancelled", "rejected", "expired", "no_show"];

/**
 * Spec section 7: ID images are deleted N days after the customer's last booking closes,
 * unless there is an open damage or payment dispute. The customer stays verified.
 */
export async function deleteOldIdImages(now = new Date()): Promise<number> {
  const db = createAdminClient();
  const { data: s } = await db.from("settings").select("value").eq("key", "id_image_retention_days").single();
  const days = typeof s?.value === "number" ? s.value : 90;
  const { data: docs } = await db.from("identity_documents").select("id, customer_id, front_path, back_path, selfie_path, created_at").is("deleted_at", null).limit(500);
  let deleted = 0;
  for (const d of docs ?? []) {
    const { data: bookings } = await db.from("bookings").select("id, status").eq("customer_id", d.customer_id);
    const list = bookings ?? [];
    if (list.some((b) => !ENDED.includes(b.status) && b.status !== "held")) continue; // still renting
    const ids = list.map((b) => b.id);
    let last = new Date(d.created_at).getTime();
    if (ids.length) {
      const [{ data: ev }, { count: owed }, { count: disputes }] = await Promise.all([
        db.from("booking_events").select("created_at").in("booking_id", ids).order("created_at", { ascending: false }).limit(1),
        db.from("payments").select("id", { count: "exact", head: true }).in("booking_id", ids).eq("status", "pending"),
        db.from("damage_reports").select("id", { count: "exact", head: true }).in("booking_id", ids).eq("status", "disputed"),
      ]);
      if ((owed ?? 0) > 0 || (disputes ?? 0) > 0) continue;
      if (ev?.[0]) last = Math.max(last, new Date(ev[0].created_at).getTime());
    }
    if (now.getTime() - last < days * DAY) continue;
    const paths = [d.front_path, d.back_path, d.selfie_path].filter((p): p is string => Boolean(p));
    if (paths.length) {
      const { error } = await db.storage.from("identity").remove(paths);
      if (error) continue; // try again next time
    }
    await db.from("identity_documents").update({ front_path: null, back_path: null, selfie_path: null, deleted_at: now.toISOString() }).eq("id", d.id);
    await db.from("audit_log").insert({ actor_id: null, action: "identity.auto_delete", entity: "identity_documents", entity_id: d.id, details: { days } });
    deleted++;
  }
  return deleted;
}

/** At most one email an hour when new errors were logged. */
export async function emailNewErrors(now = new Date()): Promise<number> {
  const db = createAdminClient();
  const since = new Date(now.getTime() - 3_600_000).toISOString();
  const { data } = await db.from("error_log").select("message, path").gte("at", since).order("at", { ascending: false }).limit(50);
  if (!data?.length) return 0;
  const t = getMessages().emails.owner.errors;
  const lines = [...new Map(data.map((e) => [`${e.path ?? ""} ${e.message}`, e])).values()].slice(0, 10).map((e) => `- ${e.path ?? "?"}: ${e.message.slice(0, 160)}`);
  await sendEmail({
    subject: fill(t.subject, { n: data.length }),
    text: fill(t.body, { n: data.length, list: lines.join("\n"), link: `${siteUrl()}/admin/settings/errors` }),
    template: "owner_errors",
    to: ownerEmail(),
  });
  return data.length;
}
