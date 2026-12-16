"use server";

import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getChosenDates, getChosenPlace, getCatalogue } from "@/lib/catalogue/data";
import { pickupAt, returnAt } from "@/lib/catalogue/dates";
import { normalizePhone } from "@/lib/booking/rules";
import { getFeatures } from "@/lib/features";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";

export type AlertResult = { ok: true; message: string } | { ok: false; error: string; field?: "phone" | "email" | "consent" };

/**
 * Saves a "tell me when it's free" request for the visitor's chosen dates and place (read from
 * their cookies on the server). One message, once; never holds the gear.
 */
export async function createFreeAlert(productId: string, input: { phone: string; email: string; whatsapp: boolean }): Promise<AlertResult> {
  const t = getMessages().alerts;
  if (!(await getFeatures()).free_alerts) return { ok: false, error: t.generic };
  const [dates, place, catalogue] = await Promise.all([getChosenDates(), getChosenPlace(), getCatalogue()]);
  if (!dates) return { ok: false, error: t.chooseDates };
  const product = catalogue.products.find((p) => p.id === productId);
  if (!product) return { ok: false, error: t.generic };

  const phoneRaw = String(input.phone ?? "").trim();
  const emailRaw = String(input.email ?? "").trim().toLowerCase();
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (phoneRaw && !phone) return { ok: false, error: getMessages().checkout.details.errors.phone, field: "phone" };
  const email = emailRaw ? (z.email().max(254).safeParse(emailRaw).success ? emailRaw : undefined) : null;
  if (email === undefined) return { ok: false, error: getMessages().checkout.details.errors.email, field: "email" };
  if (!phone && !email) return { ok: false, error: t.either, field: "phone" };
  const whatsapp = Boolean(phone && input.whatsapp);
  if (phone && !whatsapp && !email) return { ok: false, error: t.tickConsent, field: "consent" };

  const db = createAdminClient();
  const contact = (q: ReturnType<ReturnType<typeof db.from>["select"]>) => (phone ? q.eq("phone", phone) : q.eq("email", email!));
  const start = pickupAt(dates).toISOString();
  const { count: same } = await contact(db.from("availability_alerts").select("id", { count: "exact", head: true }))
    .eq("product_id", productId)
    .eq("pickup_at", start)
    .is("notified_at", null);
  if (same) return { ok: true, message: t.already };
  const { count: open } = await contact(db.from("availability_alerts").select("id", { count: "exact", head: true }))
    .is("notified_at", null)
    .is("cancelled_at", null)
    .gt("pickup_at", new Date().toISOString());
  if ((open ?? 0) >= 10) return { ok: false, error: t.tooMany };

  const { data: loc } = await db.from("locations").select("id").eq("slug", place.slug).maybeSingle();
  const { error } = await db.from("availability_alerts").insert({
    product_id: productId,
    email,
    phone,
    whatsapp,
    location_id: loc?.id ?? null,
    from_date: dates.start,
    to_date: dates.end,
    pickup_at: start,
    return_at: returnAt(dates).toISOString(),
  });
  if (error) {
    console.error("createFreeAlert failed:", error.message);
    return { ok: false, error: t.generic };
  }
  return { ok: true, message: fill(t.done, { item: product.name }) };
}
