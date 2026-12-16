import "server-only";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/messages/send";
import { siteUrl } from "@/lib/booking/token";
import { formatDayTime } from "@/lib/format";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";

/*
 * "Tell me when it's free" (spec 12). Checked straight away when gear frees up (a booking is
 * cancelled, rejected, expires or is a no-show, gear comes back, a repair ends) and again by the
 * daily job as a safety net. Each alert is sent once. Email goes out by itself; WhatsApp is queued
 * for staff to send with one tap (customer ticked it, for this message only).
 */

type AlertRow = {
  id: string;
  product_id: string;
  email: string | null;
  phone: string | null;
  whatsapp: boolean;
  pickup_at: string;
  return_at: string;
  products: { name: string; slug: string; categories: { slug: string } | null } | null;
  locations: { slug: string; name: string } | null;
};

/** Checks open alerts (for these products, or all) and tells customers whose gear is now free. */
export async function checkFreeAlerts(productIds?: string[]): Promise<number> {
  try {
    const db = createAdminClient();
    const { data: f } = await db.from("settings").select("value").eq("key", "features").maybeSingle();
    if ((f?.value as { free_alerts?: boolean } | null)?.free_alerts !== true) return 0;

    // Still worth telling: pickup at least an hour away.
    const soonest = new Date(Date.now() + 3_600_000).toISOString();
    let q = db
      .from("availability_alerts")
      .select("id, product_id, email, phone, whatsapp, pickup_at, return_at, products (name, slug, categories (slug)), locations (slug, name)")
      .is("notified_at", null)
      .is("cancelled_at", null)
      .not("pickup_at", "is", null)
      .gt("pickup_at", soonest)
      .limit(500);
    if (productIds?.length) q = q.in("product_id", productIds);
    const { data } = await q;
    const alerts = (data ?? []) as unknown as AlertRow[];
    if (!alerts.length) return 0;

    // One availability check per place and period.
    const groups = new Map<string, AlertRow[]>();
    for (const a of alerts) {
      const key = `${a.locations?.slug ?? "moratuwa"}|${a.pickup_at}|${a.return_at}`;
      groups.set(key, [...(groups.get(key) ?? []), a]);
    }
    let sent = 0;
    for (const [key, list] of groups) {
      const [place, start, end] = key.split("|");
      const { data: free } = await db.rpc("catalogue_availability", { p_start: start, p_end: end, p_location: place });
      const freeNow = new Map(((free ?? []) as { product_id: string; free_units: number }[]).map((r) => [r.product_id, r.free_units]));
      for (const a of list) {
        if ((freeNow.get(a.product_id) ?? 0) < 1) continue;
        if (await tell(a)) sent++;
      }
    }
    return sent;
  } catch (e) {
    console.error("checkFreeAlerts failed:", e);
    return 0;
  }
}

async function tell(a: AlertRow): Promise<boolean> {
  const db = createAdminClient();
  // Claim it first, so two checks at once never send it twice.
  const { data: claimed } = await db.from("availability_alerts").update({ notified_at: new Date().toISOString() }).eq("id", a.id).is("notified_at", null).select("id");
  if (!claimed?.length) return false;

  const t = getMessages().alerts.message;
  const vars = {
    item: a.products?.name ?? "",
    from: formatDayTime(new Date(a.pickup_at)),
    to: formatDayTime(new Date(a.return_at)),
    place: a.locations?.name ?? "",
    link: `${siteUrl()}/gear/${a.products?.categories?.slug ?? ""}/${a.products?.slug ?? ""}`,
  };
  if (a.email) {
    await sendEmail({ template: "free_again", to: a.email, subject: fill(t.subject, vars), text: fill(t.body, vars) });
  }
  if (a.whatsapp && a.phone) {
    await db.from("message_log").insert({ channel: "whatsapp", template: "free_again", recipient: a.phone, body: fill(t.whatsapp, vars), status: "queued" });
  }
  return true;
}

/** Run the check after the response is sent, so freeing gear never waits on messages. */
export function freeAlertsSoon(productIds: (string | null | undefined)[]): void {
  const ids = [...new Set(productIds.filter((x): x is string => Boolean(x)))];
  if (!ids.length) return;
  try {
    after(() => checkFreeAlerts(ids));
  } catch {
    // Outside a request (scripts, tests): check straight away.
    void checkFreeAlerts(ids);
  }
}

/** Products on a booking, for freeAlertsSoon. */
export async function bookingProducts(bookingId: string): Promise<string[]> {
  const { data } = await createAdminClient().from("booking_items").select("product_id").eq("booking_id", bookingId);
  return (data ?? []).map((r) => r.product_id);
}
