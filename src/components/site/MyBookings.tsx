import Link from "next/link";
import { ChevronRight, RotateCcw } from "lucide-react";
import { bookAgain } from "@/app/(site)/account/actions";
import { ButtonLink } from "@/components/ui/Button";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import type { MyBooking } from "@/lib/booking/my-bookings";
import { STATUS_LOOK } from "@/lib/booking/status-look";
import { formatDayTime, formatRs } from "@/lib/format";
import { cn } from "@/lib/cn";

/** Bookings already sent from this phone (Booking tab): current ones open, past ones folded away. `wide`: each booking on one line across the page on tablets and computers. */
export function MyBookings({ current, past, wide = false }: { current: MyBooking[]; past: MyBooking[]; wide?: boolean }) {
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
      <p className="text-sm text-muted">{t.otherPhone}</p>
    </div>
  );
}

/** Account: the first few bookings on this device, current ones before past ones. The full list is on the Booking tab. */
export function RecentBookings({ current, past, limit = 3 }: { current: MyBooking[]; past: MyBooking[]; limit?: number }) {
  const t = getMessages();
  const all = [...current.map((b) => ({ b, again: false })), ...past.map((b) => ({ b, again: true }))];
  if (!all.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">{t.cart.placed.title}</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
        {all.slice(0, limit).map(({ b, again }) => (
          <Row key={b.code} b={b} again={again} />
        ))}
      </ul>
      {all.length > limit && (
        <ButtonLink href="/cart#placed" variant="secondary" className="self-start">
          {fill(t.account.allBookings, { n: all.length })}
        </ButtonLink>
      )}
    </section>
  );
}

/** The status is the same tag the shop sees (status-look). Three short lines, so four or more bookings fit on a phone screen. The full gear list and booking number are on the booking's own page. */
function Row({ b, again = false, wide = false }: { b: MyBooking; again?: boolean; wide?: boolean }) {
  const t = getMessages();
  const [first = "", ...others] = b.items;
  return (
    <li>
      <Link
        href={`/booking/${b.code}?k=${b.k}`}
        className={cn(
          "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-3 py-2.5 outline-offset-[-2px] hover:bg-hover",
          wide && "min-[768px]:grid-cols-[minmax(0,1fr)_12.5rem_6.5rem_auto] min-[768px]:gap-x-4 min-[768px]:px-4",
        )}
      >
        <span className="flex min-w-0 font-semibold">
          <span className="truncate">{first}</span>
          {others.length > 0 && (
            <>
              <span aria-hidden className="shrink-0 whitespace-pre"> {fill(t.cart.placed.more, { n: others.length })}</span>
              <span className="sr-only">, {others.join(", ")}</span>
            </>
          )}
        </span>
        <ChevronRight aria-hidden className={cn("size-4 shrink-0 justify-self-end text-muted", wide && "min-[768px]:col-start-4 min-[768px]:row-span-2 min-[768px]:row-start-1")} />
        <span className={cn("col-span-2 text-sm text-muted tabular", wide && "min-[768px]:col-span-1 min-[768px]:col-start-1 min-[768px]:row-start-2")}>
          {formatDayTime(new Date(b.pickupAt))} – {formatDayTime(new Date(b.returnAt))}
        </span>
        <span className={cn("flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted", wide && "min-[768px]:col-start-2 min-[768px]:row-span-2 min-[768px]:row-start-1")}>
          <StatusLabel {...STATUS_LOOK[b.kind]} size="tag" className="whitespace-nowrap">
            {t.booking.statusTag[b.kind === "overdue" ? "overdue" : b.status]}
          </StatusLabel>
          <span>{b.place}</span>
        </span>
        <span className={cn("shrink-0 text-right font-heading text-lg leading-6 font-bold text-ink tabular", wide && "min-[768px]:col-start-3 min-[768px]:row-span-2 min-[768px]:row-start-1")}>{formatRs(b.rentalFee)}</span>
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
