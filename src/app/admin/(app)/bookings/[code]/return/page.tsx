import type { Metadata } from "next";
import { agreedLateDayHours } from "@/lib/booking/counter";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaffAnd } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { loadBooking } from "@/lib/booking/service";
import { givenInBox, notGivenAtPickup, returnQuote } from "@/lib/booking/handover";
import { handoverMoney } from "@/lib/booking/handover-money";
import { formatDayTime } from "@/lib/format";
import { ReturnWizard } from "@/components/admin/counter/ReturnWizard";
import { CheckInWizard } from "@/components/admin/counter/CheckInWizard";
import { getBookingSettings } from "@/lib/booking/quote";
import { confirmedScans } from "@/lib/scan/service";

export const instant = false;
export const metadata: Metadata = { title: "Return" };

const THIRTY_MIN = 1800;

export default async function ReturnPage({ params, searchParams }: PageProps<"/admin/bookings/[code]/return">) {
  const code = (await params).code.toUpperCase();
  // Everything that needs only the booking number is read at the same time, so the page opens fast.
  const [me, [b, scans, notGiven, { graceHours, bank }]] = await requireStaffAnd(["owner", "staff"], () => Promise.all([loadBooking(code), confirmedScans({ code }, "return"), notGivenAtPickup(code), getBookingSettings()]));
  if (!b) notFound();
  const t = getMessages();
  // Accessories the customer didn't take at pickup aren't asked for back.
  const given = givenInBox(b, notGiven);
  const summary = {
    customer: b.customer.fullName,
    place: b.location.name,
    pickup: formatDayTime(new Date(b.pickupAt)),
    ret: formatDayTime(new Date(b.returnAt)),
    items: b.items.map((i) => (i.shortCode ? `${i.name} · ${i.shortCode}` : i.name)),
    money: handoverMoney(b),
  };
  if (b.status === "picked_up") {
    // Step 1: items back by scanning.
    const scan = (await searchParams).scan;
    return (
      <CheckInWizard
        code={b.code}
        due={{ at: b.returnAt, graceHours: b.priceSnapshot.grace_hours ?? graceHours, lateDayHours: agreedLateDayHours(b.priceSnapshot), daily: b.items.reduce((n, i) => n + i.dailyPrice, 0) }}
        items={b.items.filter((i) => i.itemStatus !== "missing").map((i) => ({ id: i.id, name: i.name, serial: i.serial, shortCode: i.shortCode, unitId: i.unitId, inBox: given[i.id] ?? i.inBox, backAt: i.itemStatus === "returned" ? i.returnedAt : null }))}
        scanned={b.items
          .filter((i) => i.itemStatus === "active")
          .flatMap((i) => {
            const first = scans.find((x) => x.booking_item_id === i.id && x.unit_id === i.unitId);
            return first ? [{ id: i.id, at: first.scanned_at }] : [];
          })}
        isOwner={me.role === "owner"}
        hasDeposit={b.depositTotal > 0}
        summary={summary}
        initialScan={typeof scan === "string" && scan.length <= 40 ? scan : null}
      />
    );
  }
  if (b.status !== "returned") {
    return (
      <div className="flex flex-col gap-4 md:gap-6">
        <h1 className="text-2xl font-bold md:text-3xl">{t.admin.counter.returnTitle}</h1>
        <p>{t.admin.bookings.status[b.status]}</p>
        <Link href={`/admin/bookings/${b.code}`} className="flex min-h-11 items-center font-medium underline underline-offset-4">
          {t.admin.today.open} {b.code}
        </Link>
      </div>
    );
  }
  const db = createAdminClient();
  // Pickup photos for the side-by-side check (short-lived links).
  const [{ data: h }, q] = await Promise.all([db.from("handovers").select("handover_photos (unit_id, storage_path)").eq("booking_id", b.id).eq("kind", "pickup").maybeSingle(), returnQuote(b)]);
  const shots = h?.handover_photos ?? [];
  const { data: signed } = shots.length ? await db.storage.from("handover-photos").createSignedUrls(shots.map((x) => x.storage_path), THIRTY_MIN) : { data: [] };

  return (
    <ReturnWizard
      code={b.code}
      hasDeposit={b.depositTotal > 0}
      bank={bank.account_number ? { bank: bank.bank, branch: bank.branch, name: bank.account_name, number: bank.account_number } : null}
      summary={summary}
      items={b.items.map((i) => ({
        id: i.id,
        name: i.name,
        serial: i.serial,
        inBox: given[i.id] ?? i.inBox,
        pickupPhotos: shots.map((x, n) => (x.unit_id === i.unitId ? (signed?.[n]?.signedUrl ?? "") : "")).filter(Boolean),
        lost: i.itemStatus === "missing",
      }))}
      quote={{ lateFee: q.late.fee, lateCharged: q.late.charged, lateDayHours: q.late.dayHours, hoursLate: q.late.hoursLate, rentalOwed: q.rentalOwed, depositHeld: q.depositHeld }}
    />
  );
}
