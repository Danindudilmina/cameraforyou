import { getMessages } from "@/i18n";
import { formatRs } from "@/lib/format";
import { moneyState } from "./counter";
import type { loadBooking } from "./service";

type Booking = NonNullable<Awaited<ReturnType<typeof loadBooking>>>;

/** The money lines beside the pickup and return steps. The deposit shows only when the booking has one. */
export function handoverMoney(b: Pick<Booking, "rentalFee" | "payments" | "depositTotal">) {
  const t = getMessages().admin;
  const m = moneyState(b.rentalFee, b.payments);
  return [
    { label: t.bookings.columns.money, value: formatRs(b.rentalFee) },
    m.rentalOwed > 0 ? { label: t.counter.rentalOwed, value: formatRs(m.rentalOwed), strong: true } : { label: t.extra.paid, value: formatRs(m.rentalPaid) },
    ...(b.depositTotal > 0 ? [{ label: t.counter.deposit, value: formatRs(b.depositTotal) }] : []),
  ];
}
