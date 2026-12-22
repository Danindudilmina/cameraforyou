import Link from "next/link";
import { ChevronRight, RotateCcw } from "lucide-react";
import { bookAgain } from "@/app/(site)/account/actions";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import type { MyBooking } from "@/lib/booking/my-bookings";
import { formatDayTime, formatRs } from "@/lib/format";

/** Bookings already sent from this phone (Booking tab): current ones open, past ones folded away. */
export function MyBookings({ current, past }: { current: MyBooking[]; past: MyBooking[] }) {
  const t = getMessages().cart.placed;
  return (
    <div className="flex flex-col gap-4">
      {current.length > 0 && (
        <ul className="flex flex-col gap-3">
          {current.map((b) => (
            <Row key={b.code} b={b} />
          ))}
        </ul>
      )}
      {past.length > 0 && (
        <details className="rounded-card border border-line bg-surface" open={!current.length}>
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{fill(t.past, { n: past.length })}</summary>
          <ul className="flex flex-col gap-3 border-t border-line p-3">
            {past.map((b) => (
              <Row key={b.code} b={b} again />
            ))}
          </ul>
        </details>
      )}
      <p className="text-sm text-muted">{t.otherPhone}</p>
    </div>
  );
}

function Row({ b, again = false }: { b: MyBooking; again?: boolean }) {
  const t = getMessages();
  const tone = b.status === "confirmed" || b.status === "picked_up" ? "success" : again ? "neutral" : "info";
  return (
    <li className="flex flex-col gap-1">
      <Link href={`/booking/${b.code}?k=${b.k}`} className="flex items-center gap-3 rounded-card border border-line bg-surface p-3 hover:bg-off-white">
        <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
          <span className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <StatusLabel tone={tone}>{t.booking.statusHeading[b.status]}</StatusLabel>
            <span className="font-heading text-xl font-bold whitespace-nowrap tabular">{formatRs(b.rentalFee)}</span>
          </span>
          <span className="font-semibold break-words">{b.items.join(", ")}</span>
          <span className="text-sm text-muted tabular">
            {formatDayTime(new Date(b.pickupAt))} – {formatDayTime(new Date(b.returnAt))}
          </span>
          <span className="text-sm text-muted">
            {b.place} · <span className="whitespace-nowrap">{b.code}</span>
          </span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
      </Link>
      {(again || b.status === "returned") && (
        <form action={bookAgain.bind(null, b.code)}>
          <button type="submit" aria-label={`${t.booking.bookAgain}: ${b.items.join(", ")}`} className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
            <RotateCcw aria-hidden className="size-4 shrink-0" />
            {t.booking.bookAgain}
          </button>
        </form>
      )}
    </li>
  );
}
