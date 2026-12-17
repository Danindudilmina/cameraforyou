"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanCode, CODE_PATTERN, endOfColomboDay } from "@/lib/coupons";
import { getMessages } from "@/i18n";

/** Coupons admin. Owner only (checked here and by row-level security). Never deleted: switch off. */

export type CouponResult = { ok: true; id: string } | { ok: false; error: string; field?: string };

const optInt = (max: number) => z.union([z.literal("").transform(() => null), z.coerce.number().int().min(1).max(max)]);

const couponInput = z.object({
  id: z.string().uuid().optional(),
  code: z.string(),
  kind: z.enum(["percent", "amount"]),
  value: z.coerce.number().int().min(1).max(10_000_000),
  validTo: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
  maxUses: optInt(100_000),
  minSpend: z.union([z.literal("").transform(() => 0), z.coerce.number().int().min(0).max(100_000_000)]),
  active: z.boolean(),
  canCombine: z.boolean(),
  note: z.string().trim().max(300),
});
export type CouponInput = z.input<typeof couponInput>;

export async function saveCoupon(raw: CouponInput): Promise<CouponResult> {
  const me = await requireStaff(["owner"]);
  const t = getMessages().admin.coupons.errors;
  const parsed = couponInput.safeParse(raw);
  if (!parsed.success) {
    const field = String(parsed.error.issues[0].path[0] ?? "");
    return { ok: false, error: (t as Record<string, string>)[field] ?? t.generic, field };
  }
  const v = parsed.data;
  if (v.kind === "percent" && v.value > 90) return { ok: false, error: t.percent, field: "value" };
  const code = cleanCode(v.code);
  if (!v.id && !CODE_PATTERN.test(code)) return { ok: false, error: t.code, field: "code" };

  const db = await createClient();
  const row = {
    kind: v.kind,
    value: v.value,
    valid_to: v.validTo ? endOfColomboDay(v.validTo) : null,
    max_uses: v.maxUses,
    min_spend: v.minSpend,
    active: v.active,
    can_combine: v.canCombine,
    note: v.note || null,
  };
  let id = v.id;
  if (id) {
    const { error } = await db.from("coupons").update(row).eq("id", id);
    if (error) return { ok: false, error: error.message };
  } else {
    const { data, error } = await db.from("coupons").insert({ ...row, code, created_by: me.userId }).select("id").single();
    if (error) return error.code === "23505" ? { ok: false, error: t.taken, field: "code" } : { ok: false, error: error.message };
    id = data.id;
  }
  await createAdminClient()
    .from("audit_log")
    .insert({ actor_id: me.userId, action: v.id ? "coupon.update" : "coupon.create", entity: "coupon", entity_id: id!, details: { code: v.id ? undefined : code, ...row } });
  revalidatePath("/admin/coupons");
  return { ok: true, id: id! };
}
