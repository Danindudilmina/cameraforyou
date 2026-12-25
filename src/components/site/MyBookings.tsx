import Link from "next/link";
import { ChevronRight, CircleCheck, Clock, RotateCcw } from "lucide-react";
import { bookAgain } from "@/app/(site)/account/actions";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import type { MyBooking } from "@/lib/booking/my-bookings";
import { STATUS_LOOK, TONE_TEXT } from "@/lib/booking/status-look";
import { formatDayTime, formatRs } from "@/lib/format";
import { cn } from "@/lib/cn";

/** Bookings of this phone and of the number entered on it (Booking tab): current ones open, past ones folded away. `wide`: the payment moves to the right side on tablets and computers. */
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
 * One amount only, the one that matters: what is left to pay, or the price once paid (or when neither is known).
 * With `wide` its lines stand level with the left side: payment status beside the booking status, the amount beside the gear.
 */
function Payment({ b, wide }: { b: MyBooking; wide: boolean }) {
  const p = getMessages().cart.placed;
  const owed = b.toPay ?? 0;
  const part = owed > 0 && owed < b.rentalFee;
  return (
    <span className={cn("flex items-center gap-x-2 justify-self-end whitespace-nowrap tabular", wide && "min-[768px]:col-start-2 min-[768px]:row-span-4 min-[768px]:row-start-1 min-[768px]:flex-col min-[768px]:items-end min-[768px]:gap-y-1 min-[768px]:self-start")}>
      <span className={cn("flex items-center gap-1 text-sm font-semibold", owed > 0 ? "text-warning" : "text-success", wide && "min-[768px]:h-[30px]")}>
        {b.toPay !== null && (
          <>
            {owed > 0 ? <Clock aria-hidden className="size-4 shrink-0" /> : <CircleCheck aria-hidden className="size-4 shrink-0" />}
            {part ? p.leftToPay : owed > 0 ? p.toPay : p.paid}
          </>
        )}
      </span>
      <span className={cn("font-semibold", wide && "min-[768px]:text-xl min-[768px]:leading-6 min-[768px]:font-bold")}>{formatRs(owed || b.rentalFee)}</span>
      {part && wide && <span className="hidden text-sm text-muted min-[768px]:block">{fill(p.ofTotal, { amount: formatRs(b.rentalFee) })}</span>}
    </span>
  );
}

/**
 * One order on every width (owner, 25 Dec): status, gear (the largest words), dates, place. The payment is on the right:
 * beside the place on phones, level with the status and the gear with `wide` from 768px.
 * The status is the same tag the shop sees (status-look). The full gear list and booking number are on the booking's own page.
 */
function Row({ b, again = false, wide = false }: { b: MyBooking; again?: boolean; wide?: boolean }) {
  const t = getMessages();
  const p = t.cart.placed;
  const [first = "", ...others] = b.items;
  return (
    <li>
      <Link
        href={`/booking/${b.code}${b.k ? `?k=${b.k}` : ""}`}
        className={cn(
          "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-3 py-3 outline-offset-[-2px] hover:bg-hover",
          wide && "min-[768px]:grid-cols-[minmax(0,1fr)_auto_auto] min-[768px]:gap-x-4 min-[768px]:px-4",
        )}
      >
        <span className={cn("col-span-2 flex flex-wrap items-center gap-x-2 gap-y-1", wide && "min-[768px]:col-span-1")}>
          <StatusLabel {...STATUS_LOOK[b.kind]} className="whitespace-nowrap max-sm:px-1.5 max-sm:py-0.5 max-sm:text-xs">
            {t.booking.statusTag[b.kind === "overdue" ? "overdue" : b.status]}
          </StatusLabel>
          {b.late && <span className={cn("text-sm font-semibold whitespace-nowrap tabular", TONE_TEXT[STATUS_LOOK[b.kind].tone])}>{b.late}</span>}
          <ChevronRight aria-hidden className={cn("ml-auto size-4 shrink-0 text-muted", wide && "min-[768px]:hidden")} />
        </span>
        {wide && <ChevronRight aria-hidden className="hidden size-4 shrink-0 text-muted min-[768px]:col-start-3 min-[768px]:row-span-4 min-[768px]:row-start-1 min-[768px]:block" />}
        <span className={cn("col-span-2 min-w-0 text-lg leading-6 font-semibold break-words", wide && "min-[768px]:col-span-1 min-[768px]:col-start-1")}>
          {first}
          {others.length > 0 && (
            <>
              <span aria-hidden className="whitespace-nowrap"> {fill(p.more, { n: others.length })}</span>
              <span className="sr-only">, {others.join(", ")}</span>
            </>
          )}
        </span>
        <span className={cn("col-span-2 text-sm text-muted tabular", wide && "min-[768px]:col-span-1 min-[768px]:col-start-1")}>
          {formatDayTime(new Date(b.pickupAt))} – {formatDayTime(new Date(b.returnAt))}
        </span>
        <span className={cn("text-sm text-muted", wide && "min-[768px]:col-start-1")}>{b.place}</span>
        <Payment b={b} wide={wide} />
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
