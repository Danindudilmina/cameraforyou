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

/** Side by side from 768px, three across once the dates fit on one line (1100px); on phones, one joined list. */
const GRID = "max-[767px]:divide-y max-[767px]:divide-line min-[768px]:grid min-[768px]:grid-cols-2 min-[768px]:gap-4 min-[1100px]:grid-cols-3";

/** Bookings of this phone and of the number entered on it (Booking tab): current ones open, past ones folded away. `wide`: the bookings are separate cards side by side, two across on tablets and three on computers. */
export function MyBookings({ current, past, byNumber, wide = false }: { current: MyBooking[]; past: MyBooking[]; byNumber: boolean; wide?: boolean }) {
  const t = getMessages().cart.placed;
  return (
    <div className="flex flex-col gap-4">
      {current.length > 0 && (
        <ul className={wide ? cn(GRID, "max-[767px]:overflow-hidden max-[767px]:rounded-card max-[767px]:border max-[767px]:border-line max-[767px]:bg-surface") : "divide-y divide-line overflow-hidden rounded-card border border-line bg-surface"}>
          {current.map((b) => (
            <Row key={b.code} b={b} wide={wide} />
          ))}
        </ul>
      )}
      {past.length > 0 && (
        <details className="rounded-card border border-line bg-surface" open={!current.length}>
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{fill(t.past, { n: past.length })}</summary>
          <ul className={cn("border-t border-line", wide ? cn(GRID, "min-[768px]:p-4") : "divide-y divide-line")}>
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
 * The gear is the largest words, then the dates, then place and price share the last line. The owner chose this phone
 * card for every width; `wide` cards in one row are equally tall, with that last line at the bottom.
 * The full gear list and booking number are on the booking's own page.
 */
function Row({ b, again = false, wide = false }: { b: MyBooking; again?: boolean; wide?: boolean }) {
  const t = getMessages();
  const [first = "", ...others] = b.items;
  return (
    <li className={cn(wide && "min-[768px]:flex min-[768px]:flex-col min-[768px]:overflow-hidden min-[768px]:rounded-card min-[768px]:border min-[768px]:border-line min-[768px]:bg-surface")}>
      <Link
        href={`/booking/${b.code}${b.k ? `?k=${b.k}` : ""}`}
        className={cn(
          "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-3 py-3 outline-offset-[-2px] hover:bg-hover",
          wide && "min-[768px]:flex-1 min-[768px]:grid-rows-[auto_auto_1fr_auto] min-[768px]:px-4",
        )}
      >
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <StatusLabel {...STATUS_LOOK[b.kind]} className="whitespace-nowrap max-sm:px-1.5 max-sm:py-0.5 max-sm:text-xs">
            {t.booking.statusTag[b.kind === "overdue" ? "overdue" : b.status]}
          </StatusLabel>
          {b.late && <span className={cn("text-sm font-semibold whitespace-nowrap tabular", TONE_TEXT[STATUS_LOOK[b.kind].tone])}>{b.late}</span>}
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 justify-self-end text-muted" />
        <span className="col-span-2 min-w-0 text-lg leading-6 font-semibold break-words">
          {first}
          {others.length > 0 && (
            <>
              <span aria-hidden className="whitespace-nowrap"> {fill(t.cart.placed.more, { n: others.length })}</span>
              <span className="sr-only">, {others.join(", ")}</span>
            </>
          )}
        </span>
        <span className="col-span-2 self-start text-sm text-muted tabular">
          {formatDayTime(new Date(b.pickupAt))} – {formatDayTime(new Date(b.returnAt))}
        </span>
        <span className="text-sm text-muted">{b.place}</span>
        <span className="justify-self-end font-semibold whitespace-nowrap tabular">{formatRs(b.rentalFee)}</span>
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
