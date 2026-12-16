import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { ScanScreen } from "@/components/admin/scan/ScanScreen";

export const instant = false;
export const metadata: Metadata = { title: "Scan" };

/** The Scan screen: look up any item, prepare a pickup, or check stock. */
export default async function ScanPage({ searchParams }: PageProps<"/admin/scan">) {
  const me = await requireStaff();
  const q = await searchParams;
  const mode = q.mode === "prepare" || q.mode === "stock" ? q.mode : "lookup";
  const code = typeof q.code === "string" && /^[A-Za-z0-9-]{4,20}$/.test(q.code) ? q.code : null;
  return <ScanScreen initialMode={me.role === "partner" && mode === "prepare" ? "lookup" : mode} initialCode={code} canPrepare={me.role !== "partner"} />;
}
