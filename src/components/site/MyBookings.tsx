import Link from "next/link";
import { ChevronRight, RotateCcw } from "lucide-react";
import { bookAgain } from "@/app/(site)/account/actions";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import type { MyBooking } from "@/lib/booking/my-bookings";
import { STATUS_LOOK, TONE_TEXT } from "@/lib/booking/status-look";
import { formatDayTime, formatRs } from "@/lib/format";

/** Bookings already sent from this phone (Booking tab): current ones open, past ones folded away. */
export function MyBookings({ current, past }: { current: MyBooking[]; past: MyBooking[] }) {
  const t = getMessages().cart.placed;
  return (
    <div className="flex flex-col gap-4">
      {current.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
          {current.map((b) => (
            <Row key={b.code} b={b} />
          ))}
        </ul>
      )}
      {past.length > 0 && (
        <details className="rounded-card border border-line bg-surface" open={!current.length}>
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{fill(t.past, { n: past.length })}</summary>
          <ul className="divide-y divide-line border-t border-line">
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

/** Three short lines, so four or more bookings fit on a phone screen. The full gear list and booking number are on the booking's own page. */
function Row({ b, again = false }: { b: MyBooking; again?: boolean }) {
  const t = getMessages();
  // Same colours as the shop sees (status-look).
  const { tone, Icon } = STATUS_LOOK[b.kind];
  const [first = "", ...others] = b.items;
  return (
    <li>
      <Link
        href={`/booking/${b.code}?k=${b.k}`}
        className="flex flex-col gap-0.5 px-3 py-2.5 outline-offset-[-2px] hover:bg-off-white"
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
        <span className="flex items-end justify-between gap-2 text-sm text-muted">
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">
            <span className={cn("inline-flex items-center gap-1 font-semibold", TONE_TEXT[tone])}>
              <Icon aria-hidden className="size-4 shrink-0" />
              {b.kind === "overdue" ? t.booking.overdue : t.booking.statusHeading[b.status]}
              <span aria-hidden className="font-normal text-muted">·</span>
            </span>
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
