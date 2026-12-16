import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { loadBooking } from "@/lib/booking/service";
import { returnQuote } from "@/lib/booking/handover";
import { ReturnWizard } from "@/components/admin/counter/ReturnWizard";

export const instant = false;
export const metadata: Metadata = { title: "Return" };

const THIRTY_MIN = 1800;

export default async function ReturnPage({ params }: PageProps<"/admin/bookings/[code]/return">) {
  await requireStaff(["owner", "staff"]);
  const { code } = await params;
  const b = await loadBooking(code.toUpperCase());
  if (!b) notFound();
  const t = getMessages();
  if (b.status !== "picked_up") {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-3xl font-bold">{t.admin.counter.returnTitle}</h1>
        <p>{t.booking.statusHeading[b.status]}</p>
        <Link href={`/admin/bookings/${b.code}`} className="flex min-h-11 items-center font-medium underline underline-offset-4">
          {t.admin.today.open} {b.code}
        </Link>
      </div>
    );
  }
  const db = createAdminClient();
  // Pickup photos for the side-by-side check (short-lived links).
  const { data: h } = await db.from("handovers").select("handover_photos (unit_id, storage_path)").eq("booking_id", b.id).eq("kind", "pickup").maybeSingle();
  const shots = h?.handover_photos ?? [];
  const { data: signed } = shots.length ? await db.storage.from("handover-photos").createSignedUrls(shots.map((x) => x.storage_path), THIRTY_MIN) : { data: [] };
  const q = await returnQuote(b);

  return (
    <ReturnWizard
      code={b.code}
      items={b.items.map((i) => ({
        id: i.id,
        name: i.name,
        serial: i.serial,
        inBox: i.inBox,
        pickupPhotos: shots.map((x, n) => (x.unit_id === i.unitId ? (signed?.[n]?.signedUrl ?? "") : "")).filter(Boolean),
      }))}
      quote={{ lateFee: q.late.fee, lateDays: q.late.days, hoursLate: q.late.hoursLate, rentalOwed: q.rentalOwed, depositHeld: q.depositHeld }}
    />
  );
}
