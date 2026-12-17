"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { SETTINGS_TAG } from "@/lib/catalogue/data";

/** Owner only: publish a review, or keep it off the site (also used to take a published one down). */
export async function decideReview(id: string, to: "approved" | "rejected"): Promise<{ ok: boolean }> {
  const me = await requireStaff(["owner"]);
  if (!z.uuid().safeParse(id).success || !["approved", "rejected"].includes(to)) return { ok: false };
  const db = createAdminClient();
  const { error } = await db.from("reviews").update({ status: to, approved_by: me.userId, decided_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false };
  await db.from("audit_log").insert({ actor_id: me.userId, action: `review.${to}`, entity: "reviews", entity_id: id, details: {} });
  updateTag(SETTINGS_TAG);
  revalidatePath("/admin/reviews");
  return { ok: true };
}
