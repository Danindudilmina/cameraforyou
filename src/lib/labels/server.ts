import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/booking/token";
import { finalLabelsAllowed } from "./codes";
import type { LabelItem } from "./pdf";

/** Final labels only once cameraforyou.lk is live; until then every label says TEST. */
export function labelMode() {
  const site = siteUrl();
  return { site, final: finalLabelsAllowed(site, process.env.SITE_LIVE === "true") };
}

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/** Active labels for these units, in the order given. Partners only get their location's units. */
export async function labelItems(unitIds: string[], locationId: string | null = null): Promise<LabelItem[]> {
  if (!unitIds.length) return [];
  let q = createAdminClient().from("units").select("id, short_code, location_id, products (name), unit_labels (code, active)").in("id", unitIds);
  if (locationId) q = q.eq("location_id", locationId);
  const { data } = await q;
  const byId = new Map((data ?? []).map((u) => [u.id as string, u]));
  return unitIds.flatMap((id) => {
    const u = byId.get(id);
    const label = (u?.unit_labels as { code: string; active: boolean }[] | null)?.find((l) => l.active);
    return u && label ? [{ code: label.code, shortCode: u.short_code as string, name: one(u.products as unknown as { name: string } | null)?.name ?? "" }] : [];
  });
}
