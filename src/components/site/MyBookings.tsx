import Link from "next/link";
import { ChevronRight, Lock, RotateCcw } from "lucide-react";
import { bookAgain } from "@/app/(site)/account/actions";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import type { MyBooking } from "@/lib/booking/my-bookings";
import { STATUS_LOOK } from "@/lib/booking/status-look";
import { formatDay, formatDayTime, formatRs } from "@/lib/format";
import { cn } from "@/lib/cn";

/** Bookings of this phone and of the number entered on it (Booking tab): current ones open, past ones folded away. The two kinds are never mixed in one list: they show different things. `wide`: each booking on one line across the page on tablets and computers. */
export function MyBookings({ current, past, wide = false }: { current: MyBooking[]; past: MyBooking[]; wide?: boolean }) {
  const t = getMessages().cart.placed;
  const own = current.filter((b) => b.k);
  const found = current.filter((b) => !b.k);
  const list = (rows: MyBooking[]) => (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
      {rows.map((b, i) => (
        <Row key={b.k ?? i} b={b} wide={wide} />
      ))}
    </ul>
  );
  return (
    <div className="flex flex-col gap-4">
      {own.length > 0 && (
        <section className="flex flex-col gap-2">
          {found.length > 0 && <h2 className="text-lg font-semibold">{t.onThisDevice}</h2>}
          {list(own)}
        </section>
      )}
      {found.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{t.byNumber}</h2>
          <p className="text-sm text-muted">{t.lookOnly}</p>
          {list(found)}
        </section>
      )}
      {past.length > 0 && (
        <details className="rounded-card border border-line bg-surface" open={!current.length}>
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{fill(t.past, { n: past.length })}</summary>
          <ul className="divide-y divide-line border-t border-line">
            {past.map((b, i) => (
              <Row key={b.k ?? i} b={b} again wide={wide} />
            ))}
          </ul>
        </details>
      )}
      {!found.length && <p className="text-sm text-muted">{past.some((b) => !b.k) ? t.lookOnly : t.otherPhone}</p>}
    </div>
  );
}

/** The status is the same tag the shop sees (status-look). Three short lines, so four or more bookings fit on a phone screen. The full gear list and booking number are on the booking's own page. */
function Row({ b, again = false, wide = false }: { b: MyBooking; again?: boolean; wide?: boolean }) {
  const t = getMessages();
  const [first = "", ...others] = b.items;
  const box = cn(
    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-3 py-2.5",
    wide && "min-[768px]:grid-cols-[minmax(0,1fr)_12.5rem_6.5rem_1rem] min-[768px]:gap-x-4 min-[768px]:px-4",
  );
  const Arrow = b.k ? ChevronRight : Lock;
  const when = b.k ? formatDayTime : formatDay;
  const inside = (
      <>
        <span className="flex min-w-0 font-semibold">
          <span className="truncate">{first}</span>
          {others.length > 0 && (
            <>
              <span aria-hidden className="shrink-0 whitespace-pre"> {fill(t.cart.placed.more, { n: others.length })}</span>
              <span className="sr-only">, {others.join(", ")}</span>
            </>
          )}
        </span>
        <Arrow aria-hidden className={cn("size-4 shrink-0 justify-self-end text-muted", wide && "min-[768px]:col-start-4 min-[768px]:row-span-2 min-[768px]:row-start-1")} />
        <span className={cn("col-span-2 text-sm text-muted tabular", wide && "min-[768px]:col-span-1 min-[768px]:col-start-1 min-[768px]:row-start-2")}>
          {when(new Date(b.pickupAt))} – {when(new Date(b.returnAt))}
        </span>
        <span className={cn("flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted", wide && "min-[768px]:col-start-2 min-[768px]:row-span-2 min-[768px]:row-start-1")}>
          <StatusLabel {...STATUS_LOOK[b.kind]} size="tag" className="whitespace-nowrap">
            {t.booking.statusTag[b.kind === "overdue" ? "overdue" : b.status]}
          </StatusLabel>
          {b.k && <span>{b.place}</span>}
        </span>
        <span className={cn("shrink-0 text-right font-heading text-lg leading-6 font-bold text-ink tabular", wide && "min-[768px]:col-start-3 min-[768px]:row-span-2 min-[768px]:row-start-1")}>{formatRs(b.rentalFee)}</span>
      </>
  );
  return (
    <li>
      {b.k ? (
        <Link href={`/booking/${b.code}?k=${b.k}`} className={cn(box, "outline-offset-[-2px] hover:bg-hover")}>
          {inside}
        </Link>
      ) : (
        <div className={box}>{inside}</div>
      )}
      {b.k && (again || b.status === "returned") && (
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
