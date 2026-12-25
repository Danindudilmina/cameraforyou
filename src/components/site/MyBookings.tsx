import Link from "next/link";
import { ChevronRight, RotateCcw } from "lucide-react";
import { bookAgain } from "@/app/(site)/account/actions";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import type { MyBooking } from "@/lib/booking/my-bookings";
import { STATUS_LOOK, TONE_TEXT } from "@/lib/booking/status-look";
import { formatDayTime, formatRs } from "@/lib/format";
import { cn } from "@/lib/cn";

/** Bookings of this phone and of the number entered on it (Booking tab): current ones open, past ones folded away. `wide`: status and dates share one line on tablets and computers. */
export function MyBookings({ current, past, byNumber, wide = false }: { current: MyBooking[]; past: MyBooking[]; byNumber: boolean; wide?: boolean }) {
  const t = getMessages().cart.placed;
  return (
    <div className="flex flex-col gap-4">
      {current.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
          {current.map((b) => (
            <Row key={b.code} b={b} wide={wide} />
          ))}
        </ul>
      )}
      {past.length > 0 && (
        <details className="rounded-card border border-line bg-surface" open={!current.length}>
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{fill(t.past, { n: past.length })}</summary>
          <ul className="divide-y divide-line border-t border-line">
            {past.map((b) => (
              <Row key={b.code} b={b} again wide={wide} />
            ))}
          </ul>
        </details>
      )}
      {!byNumber && <p className="text-sm text-muted">{t.otherPhone}</p>}
    </div>
  );
}

/**
 * Status first, as on the shop's own cards (owner, 25 Dec); the tag is the same one the shop sees (status-look).
 * Phones: the gear is the largest words, then the dates, then place and price share the last line.
 * `wide` from 768px: status, dates and place on one line, the gear under them, the price on the right.
 * The full gear list and booking number are on the booking's own page.
 */
function Row({ b, again = false, wide = false }: { b: MyBooking; again?: boolean; wide?: boolean }) {
  const t = getMessages();
  const [first = "", ...others] = b.items;
  return (
    <li>
      <Link
        href={`/booking/${b.code}${b.k ? `?k=${b.k}` : ""}`}
        className={cn(
          "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-3 py-3 outline-offset-[-2px] hover:bg-hover",
          wide && "min-[768px]:grid-cols-[auto_minmax(0,1fr)_auto_auto] min-[768px]:px-4",
        )}
      >
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <StatusLabel {...STATUS_LOOK[b.kind]} className="whitespace-nowrap max-sm:px-1.5 max-sm:py-0.5 max-sm:text-xs">
            {t.booking.statusTag[b.kind === "overdue" ? "overdue" : b.status]}
          </StatusLabel>
          {b.late && <span className={cn("text-sm font-semibold whitespace-nowrap tabular", TONE_TEXT[STATUS_LOOK[b.kind].tone])}>{b.late}</span>}
        </span>
        <ChevronRight aria-hidden className={cn("size-4 shrink-0 justify-self-end text-muted", wide && "min-[768px]:col-start-4 min-[768px]:row-span-2 min-[768px]:row-start-1")} />
        <span className={cn("col-span-2 min-w-0 text-lg leading-6 font-semibold break-words", wide && "min-[768px]:col-start-1 min-[768px]:row-start-2")}>
          {first}
          {others.length > 0 && (
            <>
              <span aria-hidden className="whitespace-nowrap"> {fill(t.cart.placed.more, { n: others.length })}</span>
              <span className="sr-only">, {others.join(", ")}</span>
            </>
          )}
        </span>
        <span className={cn("col-span-2 text-sm text-muted tabular", wide && "min-[768px]:col-span-1 min-[768px]:col-start-2 min-[768px]:row-start-1")}>
          {formatDayTime(new Date(b.pickupAt))} – {formatDayTime(new Date(b.returnAt))}
          {wide && b.place && <span className="hidden min-[768px]:inline"> · {b.place}</span>}
        </span>
        <span className={cn("text-sm text-muted", wide && "min-[768px]:hidden")}>{b.place}</span>
        <span className={cn("justify-self-end font-semibold whitespace-nowrap tabular", wide && "min-[768px]:col-start-3 min-[768px]:row-span-2 min-[768px]:row-start-1 min-[768px]:text-lg")}>{formatRs(b.rentalFee)}</span>
      </Link>
      {(again || b.status === "returned") && (
        <form action={bookAgain.bind(null, b.code)} className={cn("px-3 pb-1", wide && "min-[768px]:px-4")}>
          <button type="submit" aria-label={`${t.booking.bookAgain}: ${b.items.join(", ")}`} className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
            <RotateCcw aria-hidden className="size-4 shrink-0" />
            {t.booking.bookAgain}
          </button>
        </form>
      )}
    </li>
  );
}
