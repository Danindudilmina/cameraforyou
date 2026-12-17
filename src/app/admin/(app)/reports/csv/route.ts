import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getFeatures } from "@/lib/features";
import { loadReports, pickRange } from "@/lib/reports-data";
import { toCsv } from "@/lib/reports";

/** CSV download for one Reports section. Owner only; Reports must be switched on. */
export async function GET(request: Request) {
  await requireStaff(["owner"]);
  if (!(await getFeatures()).reports) notFound();
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind");
  const months = pickRange(url.searchParams.get("months"));
  const r = await loadReports(months);

  let body: string;
  switch (kind) {
    case "income":
      body = toCsv(
        ["Month", "Rental received (Rs)", "Late and damage charges (Rs)", "Refunds paid (Rs)", "Income (Rs, deposits not counted)"],
        r.income.map((m) => [m.month, m.rental, m.charges, m.refunds, m.income]),
      );
      break;
    case "bookings":
      body = toCsv(
        ["Month made", "Bookings made", "Going ahead or done", "Cancelled", "No-show", "Expired or rejected"],
        r.bookings.map((m) => [m.month, m.made, m.goingAhead, m.cancelled, m.noShow, m.expiredOrRejected]),
      );
      break;
    case "gear":
      body = toCsv(
        ["Gear", "Unit", "Place", "Rentals", "Days rented", "Earned (Rs)", "Purchase cost (Rs)", "Earned as % of cost"],
        r.use.map((u) => [u.product, u.label, u.place, u.rentals, u.days, u.earned, u.purchase_cost, u.paidBackPercent]),
      );
      break;
    case "deposits":
      body = toCsv(
        ["Booking", "Customer", "Status", "Deposit held (Rs)"],
        r.deposits.map((d) => [d.code, d.customer, d.status, d.held]),
      );
      break;
    case "searches":
      body = toCsv(["Search words", "Times searched with nothing to offer", "We don't have it", "Booked for their dates"], r.searched.map((s) => [s.words, s.times, s.noGear, s.bookedOut]));
      break;
    case "wanted":
      body = toCsv(["Gear", "Times asked while booked out", "Told it was free"], r.wanted.map((w) => [w.product, w.asked, w.told]));
      break;
    default:
      notFound();
  }
  const day = new Date().toISOString().slice(0, 10);
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="cfy-${kind}-${months}m-${day}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
