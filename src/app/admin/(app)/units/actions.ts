"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { alertLostBooked } from "@/lib/booking/lost-gear";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";

type Done = { ok: true } | { ok: false; error: string };
const reason = z.string().trim().min(3).max(300);

/** New code for a scratched or lost label. The old label stops working; history stays. */
export async function replaceLabel(unitId: string, why: string): Promise<Done> {
  const me = await requireStaff(["owner"]);
  if (!z.uuid().safeParse(unitId).success || !reason.safeParse(why).success) return { ok: false, error: getMessages().admin.counter.reasonNeeded };
  const { error } = await createAdminClient().rpc("replace_unit_label", { p_unit: unitId, p_by: me.userId, p_reason: why.trim() });
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/admin/units/${unitId}`);
  return { ok: true };
}

/** Lost or stolen: the unit can't be booked, and any scan of it warns staff and emails the owner. */
export async function reportLost(unitId: string, why: string): Promise<Done> {
  const me = await requireStaff(["owner"]);
  if (!z.uuid().safeParse(unitId).success || !reason.safeParse(why).success) return { ok: false, error: getMessages().admin.counter.reasonNeeded };
  const db = createAdminClient();
  const { data: now, error } = await db.from("units").update({ lost_at: new Date().toISOString(), lost_reason: why.trim(), lost_by: me.userId, active: false }).eq("id", unitId).is("lost_at", null).select("id");
  if (error) return { ok: false, error: error.message };
  await db.from("audit_log").insert({ actor_id: me.userId, action: "unit.lost", entity: "units", entity_id: unitId, details: { reason: why.trim() } });
  if (now?.length) await alertLostBooked(unitId);
  revalidatePath("/admin/today");
  revalidatePath(`/admin/units/${unitId}`);
  return { ok: true };
}

export async function markFound(unitId: string): Promise<Done> {
  const me = await requireStaff(["owner"]);
  if (!z.uuid().safeParse(unitId).success) return { ok: false, error: "Not found." };
  const db = createAdminClient();
  const { data: u } = await db.from("units").select("lost_at, lost_reason").eq("id", unitId).maybeSingle();
  if (!u?.lost_at) return { ok: true };
  const { error } = await db.from("units").update({ lost_at: null, lost_reason: null, lost_by: null, active: true }).eq("id", unitId);
  if (error) return { ok: false, error: error.message };
  await db.from("audit_log").insert({ actor_id: me.userId, action: "unit.found", entity: "units", entity_id: unitId, details: { wasLostAt: u.lost_at, reason: u.lost_reason } });
  revalidatePath(`/admin/units/${unitId}`);
  return { ok: true };
}
