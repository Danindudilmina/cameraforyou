import type { Metadata } from "next";
import { requireStaffAnd } from "@/lib/auth";
import { anotherGearDates } from "@/lib/booking/another-gear";
import { displayPhone } from "@/lib/booking/rules";
import { loadBooking } from "@/lib/booking/service";
import { getPlaces } from "@/lib/catalogue/data";
import { getMessages } from "@/i18n";
import { BackBar } from "@/components/admin/BackBar";
import { NewBookingForm } from "@/components/admin/NewBookingForm";
import { bookForCaller, findCaller, gearForDates } from "./actions";

export const instant = false;
export const metadata: Metadata = { title: "New booking" };

export default async function NewBookingPage({ searchParams }: PageProps<"/admin/bookings/new">) {
  const { for: returned } = await searchParams;
  // Only the booking number is in the address; the customer's details are read here.
  const [, [places, b]] = await requireStaffAnd(["owner", "staff"], () => Promise.all([getPlaces(), typeof returned === "string" ? loadBooking(returned) : null]));
  const n = getMessages().admin.newBooking;
  const start = b ? { code: b.code, name: b.customer.fullName, phone: displayPhone(b.customer.phone), place: b.location.slug, ...anotherGearDates(b.returnAt) } : undefined;
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href={b ? `/admin/bookings/${b.code}` : "/admin/bookings"} label={b ? b.code : n.back} />
      <h1 className="text-2xl font-bold md:text-3xl">{n.title}</h1>
      <NewBookingForm places={places.map((p) => ({ slug: p.slug, name: p.name }))} load={gearForDates} find={findCaller} book={bookForCaller} start={start} />
    </div>
  );
}
