import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ReportsView } from "@/components/admin/ReportsView";
import { loadReports, pickRange } from "@/lib/reports-data";

export const instant = false;
export const metadata: Metadata = { title: "Reports preview", robots: { index: false, follow: false } };

/** Development only: the owner's Reports screen with the current (DEMO) data, no sign-in. */
export default async function ReportsPreviewPage({ searchParams }: PageProps<"/design/reports">) {
  if (process.env.NODE_ENV === "production") notFound();
  await connection();
  const range = pickRange((await searchParams).months);
  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col px-4 py-6">
      <ReportsView deposits r={await loadReports(range)} range={range} />
    </main>
  );
}
