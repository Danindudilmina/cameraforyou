import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { getPlaces } from "@/lib/catalogue/data";
import { getMessages } from "@/i18n";
import { BackBar } from "@/components/admin/BackBar";
import { NewBookingForm } from "@/components/admin/NewBookingForm";
import { bookForCaller, findCaller, gearForDates } from "./actions";

export const instant = false;
export const metadata: Metadata = { title: "New booking" };

export default async function NewBookingPage() {
  await requireStaff(["owner", "staff"]);
  const n = getMessages().admin.newBooking;
  const places = await getPlaces();
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/bookings" label={n.back} />
      <h1 className="text-2xl font-bold md:text-3xl">{n.title}</h1>
      <NewBookingForm places={places.map((p) => ({ slug: p.slug, name: p.name }))} load={gearForDates} find={findCaller} book={bookForCaller} />
    </div>
  );
}
