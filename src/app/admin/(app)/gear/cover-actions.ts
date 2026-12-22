"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CATALOGUE_TAG } from "@/lib/catalogue/data";
import { COVER_KEY, readCover, type Cover } from "@/lib/catalogue/covers";
import type { ActionResult } from "./actions";

/* Cover photos waiting for a decision. Owner only. Nothing here replaces a photo that is already on the gear. */

const idSchema = z.uuid();

async function waiting(productId: string): Promise<Cover | null> {
  const { data } = await createAdminClient().from("settings").select("value").eq("key", COVER_KEY + productId).maybeSingle();
  const cover = readCover(data?.value);
  return cover?.status === "choose" ? cover : null;
}

async function decide(productId: string, cover: Cover, status: Cover["status"], userId: string): Promise<string | null> {
  const { error } = await createAdminClient()
    .from("settings")
    .update({ value: { ...cover, status }, updated_by: userId, updated_at: new Date().toISOString() })
    .eq("key", COVER_KEY + productId);
  updateTag(CATALOGUE_TAG);
  revalidatePath("/admin/gear");
  revalidatePath(`/admin/gear/${productId}`);
  return error?.message ?? null;
}

/** "Use this": the photo goes on the gear, with its credit. */
export async function useCover(productId: string, path: string): Promise<ActionResult> {
  const me = await requireStaff(["owner"]);
  const id = idSchema.parse(productId);
  const cover = await waiting(id);
  const option = cover?.options.find((o) => o.path === path && o.path.startsWith(`products/${id}/`));
  if (!cover || !option) return { ok: false, error: "gone" };
  const supabase = await createClient();
  const { data: product, error: e0 } = await supabase.from("products").select("name, product_images (id)").eq("id", id).single();
  if (e0) return { ok: false, error: e0.message };
  if (!product.product_images.length) {
    const { error } = await supabase.from("product_images").insert({ product_id: id, storage_path: option.path, width: option.width, height: option.height, alt: product.name, sort_order: 0 });
    if (error) return { ok: false, error: error.message };
  }
  const error = await decide(id, cover, "used", me.userId);
  return error ? { ok: false, error } : { ok: true };
}

/** "None": keep the placeholder; the gear needs the owner's own photo. */
export async function noCover(productId: string): Promise<ActionResult> {
  const me = await requireStaff(["owner"]);
  const id = idSchema.parse(productId);
  const cover = await waiting(id);
  if (!cover) return { ok: false, error: "gone" };
  const error = await decide(id, cover, "own_photo", me.userId);
  return error ? { ok: false, error } : { ok: true };
}
