import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getFeatures } from "@/lib/features";
import { loadReports, pickRange } from "@/lib/reports-data";
import { ReportsView } from "@/components/admin/ReportsView";

export const instant = false;
export const metadata: Metadata = { title: "Reports" };

/** Owner only, and only when Reports is switched on in Settings → New features. */
export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  await requireStaff(["owner"]);
  if (!(await getFeatures()).reports) notFound();
  const range = pickRange((await searchParams).months);
  return <ReportsView r={await loadReports(range)} range={range} />;
}
