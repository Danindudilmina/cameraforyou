import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { loadCalendar } from "@/lib/calendar-data";
import { CalendarView } from "@/components/admin/CalendarView";

export const instant = false;
export const metadata: Metadata = { title: "Calendar preview", robots: { index: false, follow: false } };

/** Development only: the admin Calendar with the current (DEMO) data, no sign-in. Links inside go to the real admin. */
export default async function CalendarPreviewPage({ searchParams }: PageProps<"/design/calendar">) {
  if (process.env.NODE_ENV === "production") notFound();
  await connection();
  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col px-4 py-6">
      <CalendarView d={await loadCalendar(await searchParams)} base="/design/calendar" />
    </main>
  );
}
