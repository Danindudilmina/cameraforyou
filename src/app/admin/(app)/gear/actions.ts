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
    const msg = field === "dailyPrice" ? t.errors.price : ["deposit", "replacementValue"].includes(field) ? t.errors.money : field === "name" && String(input.name ?? "").trim().length < 2 ? t.errors.name : field === "categoryId" ? t.errors.category : fill(t.errors.checkField, { field: (t.fields as Record<string, string>)[field] ?? field });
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

export async function addProductImage(input: z.input<typeof imageInput>): Promise<ActionResult<{ id: string }>> {
  await requireStaff(["owner"]);
  const v = imageInput.parse(input);
  if (!v.path.startsWith(`products/${v.productId}/`)) return { ok: false, error: "wrong folder" };
  const supabase = await db();
  const { data: last } = await supabase.from("product_images").select("sort_order").eq("product_id", v.productId).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase
    .from("product_images")
    .insert({
      product_id: v.productId,
      storage_path: v.path,
      width: v.width,
      height: v.height,
      alt: v.alt || null,
      sort_order: (last?.sort_order ?? -1) + 1,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };
  refresh(v.productId);
  return { ok: true, data: { id: data.id } };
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

/** Put the photos in this order (the first is shown on cards). */
export async function setImageOrder(productId: string, imageIds: string[]): Promise<ActionResult> {
  await requireStaff(["owner"]);
  const pid = idSchema.parse(productId);
  const list = z.array(idSchema).max(50).parse(imageIds);
  const supabase = await db();
  for (let k = 0; k < list.length; k++) {
    await supabase.from("product_images").update({ sort_order: k }).eq("id", list[k]).eq("product_id", pid);
  }
  refresh(pid);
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
    return { ok: false, error: issue.path[0] === "serialNumber" ? t.errors.required : fill(t.errors.checkField, { field: (t.unitsSection as unknown as Record<string, string>)[String(issue.path[0])] ?? String(issue.path[0] ?? "") }), field: String(issue.path[0] ?? "") };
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

/** Before creating new gear: which of these serial numbers are already used by another unit. */
export async function takenSerials(serials: string[], exceptUnitIds: string[] = []): Promise<string[]> {
  await requireStaff(["owner"]);
  const list = serials.map((x) => x.trim()).filter(Boolean).slice(0, 50);
  if (!list.length) return [];
  const { data } = await (await db()).from("units").select("id, serial_number").in("serial_number", list);
  return (data ?? []).filter((u) => !exceptUnitIds.includes(u.id)).map((u) => u.serial_number);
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

// ---------------------------------------------------------------------------
// Import from a spreadsheet (the same columns as "Download CSV"). Adds and updates; never deletes.
// ---------------------------------------------------------------------------

export type ImportSummary = { newProducts: number; updatedProducts: number; newUnits: number; updatedUnits: number; errors: string[] };

const COLS = {
  product: "Product",
  slug: "Slug",
  category: "Category",
  brand: "Brand",
  summary: "Summary",
  mount: "Mount",
  sensor: "Sensor",
  price: "Price a day (Rs)",
  deposit: "Deposit (Rs)",
  replacement: "Replacement value (Rs)",
  status: "Status",
  serial: "Unit serial",
  unitName: "Unit name",
  condition: "Condition",
  available: "Unit available",
  bought: "Purchase date",
  cost: "Purchase cost (Rs)",
} as const;

const CONDITIONS = ["excellent", "good", "fair", "needs_repair", "retired"];
const money = (v: string) => (v === "" ? null : /^\d+$/.test(v.replace(/[,\s]|Rs/gi, "")) ? Number(v.replace(/[,\s]|Rs/gi, "")) : NaN);

async function planImport(csv: string) {
  const { parseCsv } = await import("@/lib/csv");
  const rows = parseCsv(csv);
  const errors: string[] = [];
  if (rows.length < 2) return { errors: ["The file has no rows. Use the same columns as Download CSV."], products: [], units: [] };
  const head = rows[0];
  const at = (k: keyof typeof COLS) => head.findIndex((h) => h.toLowerCase() === COLS[k].toLowerCase());
  for (const k of ["product", "category", "price", "deposit"] as const) if (at(k) < 0) errors.push(`Missing column "${COLS[k]}".`);
  if (errors.length) return { errors, products: [], units: [] };

  const supabase = await db();
  const [{ data: cats }, { data: existing }, { data: locs }] = await Promise.all([
    supabase.from("categories").select("id, name"),
    supabase.from("products").select("id, slug, name"),
    supabase.from("locations").select("id, slug").eq("slug", "moratuwa"),
  ]);
  const products = new Map<string, { id: string | null; slug: string | null; row: Record<string, unknown>; brand: string }>();
  const units: { key: string; serial: string; row: Record<string, unknown> }[] = [];
  rows.slice(1).forEach((r, n) => {
    const line = n + 2;
    const get = (k: keyof typeof COLS) => (at(k) >= 0 ? (r[at(k)] ?? "").trim() : "");
    const name = get("product");
    if (!name) return errors.push(`Row ${line}: no product name.`);
    const cat = (cats ?? []).find((c) => c.name.toLowerCase() === get("category").toLowerCase());
    if (!cat) return errors.push(`Row ${line}: category "${get("category")}" doesn't exist.`);
    const price = money(get("price"));
    const deposit = money(get("deposit"));
    const replacement = money(get("replacement"));
    if (!price || Number.isNaN(price)) return errors.push(`Row ${line}: price a day must be a whole number of rupees.`);
    if (deposit === null || Number.isNaN(deposit)) return errors.push(`Row ${line}: deposit must be a whole number of rupees.`);
    if (Number.isNaN(replacement)) return errors.push(`Row ${line}: replacement value must be a whole number.`);
    const slug = get("slug") || null;
    const found = (existing ?? []).find((p) => (slug ? p.slug === slug : p.name.toLowerCase() === name.toLowerCase()));
    const key = found?.id ?? slug ?? name.toLowerCase();
    if (!products.has(key)) {
      const status = get("status").toLowerCase();
      products.set(key, {
        id: found?.id ?? null,
        slug: found?.slug ?? null,
        brand: get("brand"),
        row: {
          name,
          category_id: cat.id,
          summary: get("summary") || null,
          mount: get("mount") || null,
          sensor: get("sensor") || null,
          daily_price: price,
          deposit,
          replacement_value: replacement,
          ...(status === "published" ? { published: true } : status === "hidden" ? { published: false } : {}),
        },
      });
    }
    const serial = get("serial");
    if (serial) {
      const cond = get("condition").toLowerCase().replace(/\s+/g, "_") || "good";
      const cost = money(get("cost"));
      const bought = get("bought");
      if (!CONDITIONS.includes(cond)) return errors.push(`Row ${line}: condition must be one of ${CONDITIONS.join(", ")}.`);
      if (Number.isNaN(cost)) return errors.push(`Row ${line}: purchase cost must be a whole number.`);
      if (bought && !/^\d{4}-\d{2}-\d{2}$/.test(bought)) return errors.push(`Row ${line}: purchase date must look like 2026-12-31.`);
      units.push({
        key,
        serial,
        row: { serial_number: serial, label: get("unitName") || null, condition: cond, active: !/^no$/i.test(get("available")), purchase_date: bought || null, purchase_cost: cost, location_id: locs?.[0]?.id },
      });
    }
  });
  return { errors, products: [...products.entries()], units };
}

export async function previewImport(csv: string): Promise<ImportSummary> {
  await requireStaff(["owner"]);
  if (csv.length > 2_000_000) return { newProducts: 0, updatedProducts: 0, newUnits: 0, updatedUnits: 0, errors: ["The file is too big (2 MB at most)."] };
  const plan = await planImport(csv);
  const supabase = await db();
  const serials = plan.units.map((u) => u.serial);
  const { data: known } = serials.length ? await supabase.from("units").select("serial_number").in("serial_number", serials) : { data: [] };
  const knownSet = new Set((known ?? []).map((u) => u.serial_number));
  return {
    newProducts: plan.products.filter(([, p]) => !p.id).length,
    updatedProducts: plan.products.filter(([, p]) => p.id).length,
    newUnits: plan.units.filter((u) => !knownSet.has(u.serial)).length,
    updatedUnits: plan.units.filter((u) => knownSet.has(u.serial)).length,
    errors: plan.errors,
  };
}

export async function runImport(csv: string): Promise<ActionResult<ImportSummary>> {
  const me = await requireStaff(["owner"]);
  const summary = await previewImport(csv);
  if (summary.errors.length) return { ok: false, error: summary.errors.slice(0, 5).join(" ") };
  const plan = await planImport(csv);
  const supabase = await db();
  const ids = new Map<string, string>();
  for (const [key, p] of plan.products) {
    const brand_id = p.brand ? await brandIdFor(supabase, p.brand) : null;
    if (p.id) {
      const { error } = await supabase.from("products").update({ ...p.row, brand_id }).eq("id", p.id);
      if (error) return { ok: false, error: `${String(p.row.name)}: ${error.message}` };
      ids.set(key, p.id);
    } else {
      const slug = await uniqueSlug(supabase, slugify(String(p.row.name)));
      const { data, error } = await supabase.from("products").insert({ ...p.row, brand_id, slug }).select("id").single();
      if (error) return { ok: false, error: `${String(p.row.name)}: ${error.message}` };
      ids.set(key, data.id);
    }
  }
  for (const u of plan.units) {
    const product_id = ids.get(u.key);
    const { data: found } = await supabase.from("units").select("id, product_id").eq("serial_number", u.serial).maybeSingle();
    if (found && found.product_id !== product_id) return { ok: false, error: `Serial ${u.serial} already belongs to other gear.` };
    const { error } = found ? await supabase.from("units").update(u.row).eq("id", found.id) : await supabase.from("units").insert({ ...u.row, product_id });
    if (error) return { ok: false, error: `${u.serial}: ${error.message}` };
  }
  await createAdminClient().from("audit_log").insert({ actor_id: me.userId, action: "gear.import", entity: "products", entity_id: "csv", details: summary });
  refresh();
  return { ok: true, data: summary };
}
