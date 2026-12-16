"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { getBookingSettings } from "@/lib/booking/quote";
import { cancelByCustomer, canViewBooking, loadBooking, recordSlip, slipFolder } from "@/lib/booking/service";

/** Only the booking's own customer (private link or signed in) may act on it here. */
async function own(code: string, k: string | null) {
  const b = await loadBooking(code);
  if (!b) return null;
  const who = await canViewBooking(b, k);
  return who === "link" || who === "customer" ? b : null;
}

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

export async function slipUploadLink(code: string, k: string | null, type: string): Promise<{ ok: true; path: string; token: string } | { ok: false }> {
  const b = await own(code, k);
  const ext = EXT[type];
  if (!b || b.status !== "awaiting_payment" || !ext) return { ok: false };
  const path = `${slipFolder(b)}${crypto.randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient().storage.from("slips").createSignedUploadUrl(path);
  if (error || !data) return { ok: false };
  return { ok: true, path, token: data.token };
}

export async function confirmSlip(code: string, k: string | null, path: string): Promise<{ ok: boolean }> {
  const b = await own(code, k);
  if (!b) return { ok: false };
  // The file must really be there before the owner is told.
  const folder = path.split("/")[0];
  const { data } = await createAdminClient().storage.from("slips").list(folder);
  if (!data?.some((f) => `${folder}/${f.name}` === path)) return { ok: false };
  return recordSlip(b, path);
}

export async function cancelBooking(code: string, k: string | null): Promise<{ ok: boolean }> {
  const b = await own(code, k);
  if (!b) return { ok: false };
  const r = await cancelByCustomer(b, await getBookingSettings());
  return { ok: r.ok };
}
