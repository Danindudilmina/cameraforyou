import Link from "next/link";
import { ChevronRight, RotateCcw } from "lucide-react";
import { bookAgain } from "@/app/(site)/account/actions";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import type { MyBooking } from "@/lib/booking/my-bookings";
import { STATUS_LOOK } from "@/lib/booking/status-look";
import { formatDayTime, formatRs } from "@/lib/format";
import { cn } from "@/lib/cn";

/** Bookings already sent from this phone (Booking tab): current ones open, past ones folded away. `wide`: two side by side on tablets and computers. */
export function MyBookings({ current, past, wide = false }: { current: MyBooking[]; past: MyBooking[]; wide?: boolean }) {
  const t = getMessages().cart.placed;
  const two = "min-[768px]:grid min-[768px]:grid-cols-2 min-[768px]:gap-3 min-[768px]:divide-y-0";
  return (
    <div className="flex flex-col gap-4">
      {current.length > 0 && (
        <ul className={cn("divide-y divide-line overflow-hidden rounded-card border border-line bg-surface", wide && two, wide && "min-[768px]:overflow-visible min-[768px]:rounded-none min-[768px]:border-0 min-[768px]:bg-transparent")}>
          {current.map((b) => (
            <Row key={b.code} b={b} card={wide} />
          ))}
        </ul>
      )}
      {past.length > 0 && (
        <details className="rounded-card border border-line bg-surface" open={!current.length}>
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{fill(t.past, { n: past.length })}</summary>
          <ul className={cn("divide-y divide-line border-t border-line", wide && two, wide && "min-[768px]:p-3")}>
            {past.map((b) => (
              <Row key={b.code} b={b} again card={wide} />
            ))}
          </ul>
        </details>
      )}
      <p className="text-sm text-muted">{t.otherPhone}</p>
    </div>
  );
}

/** The status is the same tag the shop sees (status-look). Three short lines, so four or more bookings fit on a phone screen. The full gear list and booking number are on the booking's own page. */
function Row({ b, again = false, card = false }: { b: MyBooking; again?: boolean; card?: boolean }) {
  const t = getMessages();
  const [first = "", ...others] = b.items;
  return (
    <li className={card ? "min-[768px]:overflow-hidden min-[768px]:rounded-card min-[768px]:border min-[768px]:border-line min-[768px]:bg-surface" : undefined}>
      <Link
        href={`/booking/${b.code}?k=${b.k}`}
        className="flex flex-col gap-1 px-3 py-2.5 outline-offset-[-2px] hover:bg-hover"
      >
        <span className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 font-semibold">
            <span className="truncate">{first}</span>
            {others.length > 0 && (
              <>
                <span aria-hidden className="shrink-0 whitespace-pre"> {fill(t.cart.placed.more, { n: others.length })}</span>
                <span className="sr-only">, {others.join(", ")}</span>
              </>
            )}
          </span>
          <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
        </span>
        <span className="text-sm text-muted tabular">
          {formatDayTime(new Date(b.pickupAt))} – {formatDayTime(new Date(b.returnAt))}
        </span>
        <span className="flex items-center justify-between gap-2 text-sm text-muted">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <StatusLabel {...STATUS_LOOK[b.kind]} size="tag" className="whitespace-nowrap">
              {t.booking.statusTag[b.kind === "overdue" ? "overdue" : b.status]}
            </StatusLabel>
            <span>{b.place}</span>
          </span>
          <span className="shrink-0 font-heading text-lg leading-6 font-bold text-ink tabular">{formatRs(b.rentalFee)}</span>
        </span>
      </Link>
      {(again || b.status === "returned") && (
        <form action={bookAgain.bind(null, b.code)} className="px-3 pb-1">
          <button type="submit" aria-label={`${t.booking.bookAgain}: ${b.items.join(", ")}`} className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
            <RotateCcw aria-hidden className="size-4 shrink-0" />
            {t.booking.bookAgain}
          </button>
        </form>
      )}
    </li>
  );
}
