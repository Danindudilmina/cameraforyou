"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadBooking } from "@/lib/booking/service";
import { newId } from "@/lib/new-id";

/*
 * Owner decision (19 Dec 2026): customers no longer upload ID online. At pickup, staff photograph
 * the original NIC (front and back) or passport photo page. The photos go straight from the phone
 * to the private "identity" bucket through one-time links; only the owner can view them later.
 */

const PARTS = { nic: ["front", "back"], passport: ["front"] } as const;
type DocType = keyof typeof PARTS;

async function pickupBooking(code: string) {
  const me = await requireStaff(["owner", "staff"]);
  const b = await loadBooking(code.toUpperCase());
  return b && b.status === "confirmed" ? { me, b } : null;
}

export async function pickupIdUploadLinks(code: string, docType: DocType): Promise<{ ok: true; uploads: { part: string; path: string; token: string }[] } | { ok: false }> {
  const own = await pickupBooking(code);
  if (!own || !(docType in PARTS)) return { ok: false };
  const storage = createAdminClient().storage.from("identity");
  const folder = `${own.b.customer.id}/${newId()}`;
  const uploads = [];
  for (const part of PARTS[docType]) {
    const path = `${folder}/${part}.jpg`;
    const { data, error } = await storage.createSignedUploadUrl(path);
    if (error || !data) return { ok: false };
    uploads.push({ part, path, token: data.token });
  }
  return { ok: true, uploads };
}

/** Saves the ID photos taken at the counter; the customer counts as checked in person from now on. */
export async function recordPickupId(code: string, docType: DocType, paths: Record<string, string>): Promise<{ ok: boolean }> {
  const own = await pickupBooking(code);
  if (!own) return { ok: false };
  const needed = PARTS[docType];
  const prefix = `${own.b.customer.id}/`;
  if (!needed || needed.some((p) => !paths[p]?.startsWith(prefix) || paths[p].includes(".."))) return { ok: false };

  // Make sure every file really arrived.
  const db = createAdminClient();
  const folder = paths[needed[0]].split("/").slice(0, 2).join("/");
  const { data: files } = await db.storage.from("identity").list(folder);
  const have = new Set((files ?? []).map((f) => `${folder}/${f.name}`));
  if (needed.some((p) => !have.has(paths[p]))) return { ok: false };

  const now = new Date().toISOString();
  const { data: doc, error } = await db
    .from("identity_documents")
    .insert({ customer_id: own.b.customer.id, doc_type: docType, front_path: paths.front, back_path: paths.back ?? null, status: "verified", reviewed_by: own.me.userId, reviewed_at: now, review_note: `Photographed at pickup ${own.b.code}` })
    .select("id")
    .single();
  if (error) return { ok: false };
  await db.from("customers").update({ verification: "verified", verified_at: now }).eq("id", own.b.customer.id);
  await db.from("audit_log").insert({ actor_id: own.me.userId, action: "id.capture", entity: "identity_documents", entity_id: doc.id, details: { booking: own.b.code } });
  revalidatePath(`/admin/bookings/${own.b.code}/pickup`);
  return { ok: true };
}
