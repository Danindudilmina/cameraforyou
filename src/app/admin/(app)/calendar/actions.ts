"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { freeAlertsSoon } from "@/lib/alerts";

export type Result = { ok: true } | { ok: false; error: string };

const local = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
const blockInput = z.object({
  unitId: z.uuid(),
  kind: z.enum(["maintenance", "block"]),
  from: local,
  to: local,
  reason: z.string().trim().max(200).optional(),
});

/** Times typed in the form are Colombo time (+05:30 all year). */
const colombo = (v: string) => new Date(`${v}:00+05:30`);

export async function addBlock(input: z.input<typeof blockInput>): Promise<Result> {
  const me = await requireStaff(["owner", "staff"]);
  const c = getMessages().admin.calendar;
  const p = blockInput.safeParse(input);
  if (!p.success) return { ok: false, error: c.badDates };
  const from = colombo(p.data.from);
  const to = colombo(p.data.to);
  if (to <= from) return { ok: false, error: c.badDates };
  const db = createAdminClient();
  const { data: id, error } = await db.rpc("add_unit_block", {
    p_unit: p.data.unitId,
    p_kind: p.data.kind,
    p_from: from.toISOString(),
    p_to: to.toISOString(),
    p_reason: p.data.reason || null,
    p_by: me.userId,
  });
  if (error) {
    if (error.message === "unavailable") return { ok: false, error: fill(c.clash, { what: error.details ?? "" }) };
    if (error.message === "bad_dates") return { ok: false, error: c.badDates };
    return { ok: false, error: error.message };
  }
  await db.from("audit_log").insert({ actor_id: me.userId, action: `unit.${p.data.kind}`, entity: "unit_reservations", entity_id: id as string, details: { unit: p.data.unitId, from, to, reason: p.data.reason ?? null } });
  revalidatePath("/admin/calendar");
  return { ok: true };
}

export async function endBlock(id: string, cost: number | null): Promise<Result> {
  const me = await requireStaff(["owner", "staff"]);
  if (!z.uuid().safeParse(id).success || (cost !== null && (!Number.isInteger(cost) || cost < 0))) return { ok: false, error: "Check the amount." };
  const db = createAdminClient();
  const { error } = await db.rpc("end_unit_block", { p_reservation: id, p_cost: cost, p_notes: null });
  if (error) return { ok: false, error: error.message };
  const { data: r } = await db.from("unit_reservations").select("units (product_id)").eq("id", id).maybeSingle();
  freeAlertsSoon([(Array.isArray(r?.units) ? r?.units[0] : r?.units)?.product_id]);
  await db.from("audit_log").insert({ actor_id: me.userId, action: "unit.back_in_service", entity: "unit_reservations", entity_id: id, details: { cost } });
  revalidatePath("/admin/calendar");
  return { ok: true };
}
