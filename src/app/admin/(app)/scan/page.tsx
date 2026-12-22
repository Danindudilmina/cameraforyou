import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBookingSettings } from "@/lib/booking/quote";
import { ScanScreen } from "@/components/admin/scan/ScanScreen";

export const instant = false;
export const metadata: Metadata = { title: "Scan" };

/** The Scan screen: look up any item, prepare a pickup, or check stock. */
export default async function ScanPage({ searchParams }: PageProps<"/admin/scan">) {
  const me = await requireStaff();
  const q = await searchParams;
  const db = createAdminClient();
  // Shared gear is never "moved": it goes out for a booking. Kept only while something is still on its way.
  const [{ sharedStock }, { count: moving }] = await Promise.all([getBookingSettings(), db.from("units").select("id", { count: "exact", head: true }).not("moving_to", "is", null)]);
  const canMove = me.role !== "partner" && (!sharedStock || (moving ?? 0) > 0);
  const mode = q.mode === "prepare" || q.mode === "stock" || (q.mode === "move" && canMove) ? q.mode : "lookup";
  const { data: places } = await db.from("locations").select("id, name").eq("active", true).order("name");
  const code = typeof q.code === "string" && /^[A-Za-z0-9-]{4,20}$/.test(q.code) ? q.code : null;
  return <ScanScreen initialMode={me.role === "partner" && (mode === "prepare" || mode === "move") ? "lookup" : mode} initialCode={code} canPrepare={me.role !== "partner"} canMove={canMove} places={places ?? []} />;
}
