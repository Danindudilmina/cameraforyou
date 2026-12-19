import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { loadCalendar } from "@/lib/calendar-data";
import { CalendarView } from "@/components/admin/CalendarView";

export const instant = false;
export const metadata: Metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: PageProps<"/admin/calendar">) {
  await requireStaff(["owner", "staff"]);
  return <CalendarView d={await loadCalendar(await searchParams)} />;
}
