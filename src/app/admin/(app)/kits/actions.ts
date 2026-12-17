"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CATALOGUE_TAG } from "@/lib/catalogue/data";
import { slugify } from "@/lib/kits";
import { getMessages } from "@/i18n";

/** Kits admin. Owner only (checked here and by row-level security). */

export type KitResult = { ok: true; id: string } | { ok: false; error: string };

const kitInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120),
  description: z
    .string()
    .trim()
    .max(2000)
    .transform((v) => v || null),
  dailyPrice: z.coerce.number().int().min(1).max(10_000_000),
  deposit: z.coerce.number().int().min(0).max(100_000_000),
  published: z.boolean(),
  // null = shop-wide long-rental discount, [] = none, rows = this kit's own.
  discountTiers: z
    .array(z.object({ min_days: z.coerce.number().int().min(2).max(365), percent: z.coerce.number().int().min(1).max(90) }))
    .max(6)
    .refine((rows) => new Set(rows.map((r) => r.min_days)).size === rows.length, "sameDays")
    .nullable(),
  items: z
    .array(z.object({ productId: z.string().uuid(), qty: z.coerce.number().int().min(1).max(10) }))
    .min(1)
    .max(20)
    .refine((rows) => new Set(rows.map((r) => r.productId)).size === rows.length, "same"),
});
export type KitInput = z.input<typeof kitInput>;

function refresh(id?: string) {
  updateTag(CATALOGUE_TAG);
  revalidatePath("/admin/kits");
  if (id) revalidatePath(`/admin/kits/${id}`);
}

export async function saveKit(raw: KitInput): Promise<KitResult> {
  const me = await requireStaff(["owner"]);
  const t = getMessages().admin.kits;
  const parsed = kitInput.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = String(issue.path[0] ?? "");
    return { ok: false, error: issue.message === "same" ? t.errors.sameTwice : field === "discountTiers" ? t.errors.discountTiers : (t.errors as Record<string, string>)[field] ?? t.errors.generic };
  }
  const v = parsed.data;
  const db = await createClient();

  const { data: prods } = await db.from("products").select("id, is_demo, archived_at").in("id", v.items.map((i) => i.productId));
  if ((prods ?? []).length !== v.items.length || (prods ?? []).some((p) => p.archived_at)) return { ok: false, error: t.errors.items };
  const isDemo = (prods ?? []).some((p) => p.is_demo);

  const row = { name: v.name, description: v.description, daily_price: v.dailyPrice, deposit: v.deposit, discount_tiers: v.discountTiers, published: v.published, is_demo: isDemo };
  let id = v.id;
  if (id) {
    const { error } = await db.from("kits").update(row).eq("id", id);
    if (error) return { ok: false, error: error.message };
  } else {
    let slug = slugify(v.name) || "kit";
    const { data: taken } = await db.from("kits").select("slug").like("slug", `${slug}%`);
    if ((taken ?? []).some((k) => k.slug === slug)) slug = `${slug}-${(taken ?? []).length + 1}`;
    const { data, error } = await db.from("kits").insert({ ...row, slug }).select("id").single();
    if (error) return { ok: false, error: error.message };
    id = data.id;
  }

  // Items: add or update what is listed, take off what the owner removed.
  const { data: current } = await db.from("kit_items").select("product_id").eq("kit_id", id!);
  const keep = new Set(v.items.map((i) => i.productId));
  const gone = (current ?? []).map((c) => c.product_id).filter((p) => !keep.has(p));
  if (gone.length) await db.from("kit_items").delete().eq("kit_id", id!).in("product_id", gone);
  const { error: itemsError } = await db.from("kit_items").upsert(v.items.map((i) => ({ kit_id: id!, product_id: i.productId, quantity: i.qty })));
  if (itemsError) return { ok: false, error: itemsError.message };

  await createAdminClient().from("audit_log").insert({ actor_id: me.userId, action: v.id ? "kit.update" : "kit.create", entity: "kit", entity_id: id!, details: { price: v.dailyPrice, deposit: v.deposit, published: v.published } });
  refresh(id);
  return { ok: true, id: id! };
}

/** Archive (never delete): the kit leaves the site; past bookings keep their record. */
export async function archiveKit(id: string, archived: boolean): Promise<KitResult> {
  const me = await requireStaff(["owner"]);
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: getMessages().admin.kits.errors.generic };
  const db = await createClient();
  const { error } = await db.from("kits").update({ archived_at: archived ? new Date().toISOString() : null, ...(archived ? { published: false } : {}) }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  await createAdminClient().from("audit_log").insert({ actor_id: me.userId, action: archived ? "kit.archive" : "kit.restore", entity: "kit", entity_id: id, details: {} });
  refresh(id);
  return { ok: true, id };
}
