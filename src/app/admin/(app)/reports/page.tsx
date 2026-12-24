import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getFeatures } from "@/lib/features";
import { loadReports, pickRange } from "@/lib/reports-data";
import { BackBar } from "@/components/admin/BackBar";
import { getMessages } from "@/i18n";
import { ReportsView } from "@/components/admin/ReportsView";

export const instant = false;
export const metadata: Metadata = { title: "Reports" };

/** Owner only, and only when Reports is switched on in Settings → Features on or off. */
export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  await requireStaff(["owner"]);
  const features = await getFeatures();
  if (!features.reports) notFound();
  const range = pickRange((await searchParams).months);
  const r = await loadReports(range);
  return (
    <div className="flex flex-col gap-4">
      <BackBar href="/admin/more" label={getMessages().admin.more.title} className="md:hidden" />
      <ReportsView r={r} range={range} deposits={features.deposits || r.deposits.length > 0} />
    </div>
  );
}
