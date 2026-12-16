"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CATALOGUE_TAG } from "@/lib/catalogue/data";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";

/*
 * Gear admin. Owner only: every action checks the session on the server, and row-level security
 * checks it again in the database. Every change refreshes the public catalogue straight away.
 */

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string; field?: string };

const rupees = z.coerce.number().int().min(0).max(100_000_000);
const text = (max: number) => z.string().trim().max(max);
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v));

const productInput = z.object({
  id: z.string().uuid().optional(),
  name: text(120).min(2),
  categoryId: z.string().uuid(),
  brandName: text(60),
  summary: optText(160),
  description: optText(4000),
  mount: optText(40),
  sensor: optText(40),
  dailyPrice: rupees.min(1),
  deposit: rupees,
  replacementValue: z.union([rupees, z.literal("").transform(() => null), z.null()]),
  discountTiers: z.array(z.object({ min_days: z.coerce.number().int().min(2).max(365), percent: z.coerce.number().int().min(0).max(90) })).max(6).nullable(),
  inBox: z.array(text(80).min(1)).max(30),
  specs: z.array(z.tuple([text(60).min(1), text(200).min(1)])).max(60),
  shootTypes: z.array(z.enum(["wedding", "portrait", "travel", "video", "wildlife", "events"])),
  searchTerms: z.array(text(40).min(1)).max(30),
  damageInfo: optText(2000),
  worksWith: z.array(z.string().uuid()).max(30),
  popular: z.boolean(),
  published: z.boolean(),
});
export type ProductInput = z.input<typeof productInput>;

function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/\//g, "-")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70) || "item"
  );
}

async function db() {
  return createClient();
}

function refresh(productId?: string) {
  updateTag(CATALOGUE_TAG);
  revalidatePath("/admin/gear");
  if (productId) revalidatePath(`/admin/gear/${productId}`);
}

async function brandIdFor(supabase: Awaited<ReturnType<typeof db>>, name: string): Promise<string | null> {
  const clean = name.trim();
  if (!clean) return null;
  const slug = slugify(clean);
  const { data: existing } = await supabase.from("brands").select("id").eq("slug", slug).maybeSingle();
  if (existing) return existing.id;
  const { data, error } = await supabase.from("brands").insert({ slug, name: clean }).select("id").single();
  if (error) throw new Error(error.message);
  return data.id;
}

async function uniqueSlug(supabase: Awaited<ReturnType<typeof db>>, base: string, exceptId?: string) {
  for (let i = 1; i < 50; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    let q = supabase.from("products").select("id").eq("slug", slug);
    if (exceptId) q = q.neq("id", exceptId);
    const { data } = await q.maybeSingle();
    if (!data) return slug;
  }
  return `${base}-${Date.now()}`;
}

export async function saveProduct(input: ProductInput): Promise<ActionResult<{ id: string }>> {
  await requireStaff(["owner"]);
  const t = getMessages().admin.gear;
  const parsed = productInput.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = String(issue.path[0] ?? "");
    const msg = field === "dailyPrice" ? t.errors.price : ["deposit", "replacementValue"].includes(field) ? t.errors.money : issue.message;
    return { ok: false, error: msg, field };
  }
  const v = parsed.data;
  const supabase = await db();
  try {
    const brandId = await brandIdFor(supabase, v.brandName);
    const row = {
      name: v.name,
      category_id: v.categoryId,
      brand_id: brandId,
      summary: v.summary,
      description: v.description,
      mount: v.mount,
      sensor: v.sensor,
      daily_price: v.dailyPrice,
      deposit: v.deposit,
      replacement_value: v.replacementValue,
      discount_tiers: v.discountTiers,
      in_box: v.inBox,
      specs: Object.fromEntries(v.specs),
      shoot_types: v.shootTypes,
      search_terms: v.searchTerms,
      damage_info: v.damageInfo,
      works_with: v.worksWith.filter((id) => id !== v.id),
      popular: v.popular,
      published: v.published,
    };
    if (v.id) {
      const { error } = await supabase.from("products").update(row).eq("id", v.id);
      if (error) return { ok: false, error: fill(t.errors.generic, { reason: error.message }) };
      refresh(v.id);
      return { ok: true, data: { id: v.id } };
    }
    const slug = await uniqueSlug(supabase, slugify(v.name));
    const { data, error } = await supabase.from("products").insert({ ...row, slug }).select("id").single();
    if (error) return { ok: false, error: fill(t.errors.generic, { reason: error.message }) };
    refresh(data.id);
    return { ok: true, data: { id: data.id } };
  } catch (e) {
    return { ok: false, error: fill(t.errors.generic, { reason: e instanceof Error ? e.message : "unknown" }) };
  }
}

const idSchema = z.string().uuid();

export async function setArchived(productId: string, archived: boolean): Promise<ActionResult> {
  await requireStaff(["owner"]);
  const id = idSchema.parse(productId);
  const supabase = await db();
  const { error } = await supabase
    .from("products")
    .update({ archived_at: archived ? new Date().toISOString() : null, ...(archived ? { published: false } : {}) })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  refresh(id);
  return { ok: true };
}

export async function duplicateProduct(productId: string): Promise<ActionResult<{ id: string }>> {
  await requireStaff(["owner"]);
  const id = idSchema.parse(productId);
  const supabase = await db();
  const { data: p, error } = await supabase.from("products").select("*").eq("id", id).single();
  if (error || !p) return { ok: false, error: error?.message ?? "not found" };
  const name = `${p.name} (copy)`;
  const slug = await uniqueSlug(supabase, slugify(name));
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _id, created_at, updated_at, slug: _s, archived_at, ...rest } = p;
  const { data, error: e2 } = await supabase
    .from("products")
    .insert({ ...rest, name, slug, published: false, popular: false })
    .select("id")
    .single();
  if (e2) return { ok: false, error: e2.message };
  refresh(data.id);
  return { ok: true, data: { id: data.id } };
}

// ---------------------------------------------------------------------------
// Photos. The browser resizes them and uploads straight to storage (owner only, by storage
// policy); these actions record, order and remove them.
// ---------------------------------------------------------------------------
const imageInput = z.object({
  productId: z.string().uuid(),
  path: z.string().regex(/^products\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/),
  width: z.number().int().min(1).max(10000),
  height: z.number().int().min(1).max(10000),
  alt: text(160),
});

export async function addProductImage(input: z.input<typeof imageInput>): Promise<ActionResult> {
  await requireStaff(["owner"]);
  const v = imageInput.parse(input);
  if (!v.path.startsWith(`products/${v.productId}/`)) return { ok: false, error: "wrong folder" };
  const supabase = await db();
  const { data: last } = await supabase.from("product_images").select("sort_order").eq("product_id", v.productId).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("product_images").insert({
    product_id: v.productId,
    storage_path: v.path,
    width: v.width,
    height: v.height,
    alt: v.alt || null,
    sort_order: (last?.sort_order ?? -1) + 1,
  });
  if (error) return { ok: false, error: error.message };
  refresh(v.productId);
  return { ok: true };
}

export async function removeProductImage(imageId: string): Promise<ActionResult> {
  await requireStaff(["owner"]);
  const id = idSchema.parse(imageId);
  const supabase = await db();
  const { data: img, error } = await supabase.from("product_images").select("product_id, storage_path").eq("id", id).single();
  if (error || !img) return { ok: false, error: error?.message ?? "not found" };
  const { error: e2 } = await supabase.from("product_images").delete().eq("id", id);
  if (e2) return { ok: false, error: e2.message };
  const base = img.storage_path.replace(/\.webp$/, "");
  await createAdminClient().storage.from("product-images").remove([img.storage_path, `${base}-480.webp`, `${base}-960.webp`]);
  refresh(img.product_id);
  return { ok: true };
}

export async function moveProductImage(imageId: string, direction: -1 | 1): Promise<ActionResult> {
  await requireStaff(["owner"]);
  const id = idSchema.parse(imageId);
  const supabase = await db();
  const { data: img } = await supabase.from("product_images").select("product_id").eq("id", id).single();
  if (!img) return { ok: false, error: "not found" };
  const { data: all } = await supabase.from("product_images").select("id, sort_order").eq("product_id", img.product_id).order("sort_order");
  const list = [...(all ?? [])];
  const i = list.findIndex((x) => x.id === id);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= list.length) return { ok: true };
  [list[i], list[j]] = [list[j], list[i]];
  for (let k = 0; k < list.length; k++) {
    if (list[k].sort_order !== k) await supabase.from("product_images").update({ sort_order: k }).eq("id", list[k].id);
  }
  refresh(img.product_id);
  return { ok: true };
}

export async function setImageAlt(imageId: string, alt: string): Promise<ActionResult> {
  await requireStaff(["owner"]);
  const id = idSchema.parse(imageId);
  const supabase = await db();
  const { data, error } = await supabase.from("product_images").update({ alt: text(160).parse(alt) || null }).eq("id", id).select("product_id").single();
  if (error) return { ok: false, error: error.message };
  refresh(data.product_id);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Units: each physical item with its own serial number.
// ---------------------------------------------------------------------------
const unitInput = z.object({
  id: z.string().uuid().optional(),
  productId: z.string().uuid(),
  serialNumber: text(80).min(1),
  label: optText(80),
  locationId: z.string().uuid(),
  condition: z.enum(["excellent", "good", "fair", "needs_repair", "retired"]),
  purchaseDate: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal("").transform(() => null)]),
  purchaseCost: z.union([rupees, z.literal("").transform(() => null), z.null()]),
  notes: optText(1000),
  active: z.boolean(),
});
export type UnitInput = z.input<typeof unitInput>;

export async function saveUnit(input: UnitInput): Promise<ActionResult> {
  await requireStaff(["owner"]);
  const t = getMessages().admin.gear;
  const parsed = unitInput.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue.path[0] === "serialNumber" ? t.errors.required : issue.message, field: String(issue.path[0] ?? "") };
  }
  const v = parsed.data;
  const row = {
    product_id: v.productId,
    serial_number: v.serialNumber,
    label: v.label,
    location_id: v.locationId,
    condition: v.condition,
    purchase_date: v.purchaseDate,
    purchase_cost: v.purchaseCost,
    notes: v.notes,
    active: v.active,
  };
  const supabase = await db();
  const { error } = v.id ? await supabase.from("units").update(row).eq("id", v.id) : await supabase.from("units").insert(row);
  if (error) {
    if (error.code === "23505") return { ok: false, error: t.unitsSection.serialTaken, field: "serialNumber" };
    return { ok: false, error: fill(t.errors.generic, { reason: error.message }) };
  }
  refresh(v.productId);
  return { ok: true };
}

export async function archiveUnit(unitId: string): Promise<ActionResult> {
  await requireStaff(["owner"]);
  const id = idSchema.parse(unitId);
  const supabase = await db();
  const { data, error } = await supabase.from("units").update({ archived_at: new Date().toISOString(), active: false }).eq("id", id).select("product_id").single();
  if (error) return { ok: false, error: error.message };
  refresh(data.product_id);
  return { ok: true };
}
