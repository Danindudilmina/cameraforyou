import Link from "next/link";
import { Check, ChevronRight, RotateCcw } from "lucide-react";
import { bookAgain } from "@/app/(site)/account/actions";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { business } from "@/config/business";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import type { MyBooking } from "@/lib/booking/my-bookings";
import { STATUS_LOOK, TONE_TEXT } from "@/lib/booking/status-look";
import { formatDayTime, formatRs } from "@/lib/format";
import { cn } from "@/lib/cn";

/** Bookings of this phone and of the number entered on it (Booking tab): current ones open, past ones folded away. `wide`: the payment moves to the right side on tablets and computers. `compact`: short rows, while a new booking is being put together above. */
export function MyBookings({ current, past, byNumber, wide = false, compact = false }: { current: MyBooking[]; past: MyBooking[]; byNumber: boolean; wide?: boolean; compact?: boolean }) {
  const t = getMessages().cart.placed;
  return (
    <div className="flex flex-col gap-4">
      {current.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
          {current.map((b) => (
            <Row key={b.code} b={b} wide={wide} compact={compact} />
          ))}
        </ul>
      )}
      {past.length > 0 && (
        <details className="rounded-card border border-line bg-surface" open={!current.length}>
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{fill(t.past, { n: past.length })}</summary>
          <ul className="divide-y divide-line border-t border-line">
            {past.map((b) => (
              <Row key={b.code} b={b} again wide={wide} compact={compact} />
            ))}
          </ul>
        </details>
      )}
      {!byNumber && <p className="text-sm text-muted">{t.otherPhone}</p>}
    </div>
  );
}

/** When or how the money is due. Not listed (waiting for the shop, or ended): the price alone, there is nothing to do yet. */
const PAY_WHEN: Partial<Record<MyBooking["status"], "pickup" | "transfer" | "now">> = {
  awaiting_payment: "transfer",
  confirmed: "pickup",
  picked_up: "now",
  returned: "now",
  closed: "now",
};

/**
 * What the customer should do, as one plain instruction (owner's choice, 25 Dec): "Pay Rs 6,500 at pickup" stands out;
 * once paid it is a quiet "Paid Rs 9,500". Late gear and a missed pickup come before any payment.
 * Never a second coloured status: the row has one, the booking's.
 */
function Action({ b, wide }: { b: MyBooking; wide: boolean }) {
  const p = getMessages().cart.placed;
  const when = PAY_WHEN[b.status];
  const place = cn("justify-self-end text-right tabular", wide && "min-[768px]:col-start-2 min-[768px]:row-span-4 min-[768px]:row-start-1");
  const say = (big: string, small: (string | false)[]) => (
    <span className={cn(place, "flex flex-col items-end self-baseline", wide && "min-[768px]:self-center")}>
      <span className={cn("font-semibold whitespace-nowrap", wide && "min-[768px]:text-xl min-[768px]:leading-7 min-[768px]:font-bold")}>{big}</span>
      {small.filter(Boolean).map((line) => (
        <span key={line as string} className="text-sm whitespace-nowrap text-muted">{line}</span>
      ))}
    </span>
  );
  if (b.kind === "overdue") return say(p.returnNow, [!!b.lateFee && fill(p.lateFee, { amount: formatRs(b.lateFee) }), !!b.toPay && fill(p.rentalToPay, { amount: formatRs(b.toPay) })]);
  if (b.kind === "missed") return say(fill(p.callUs, { phone: business.phoneDisplay }), [p.newTime]);
  if (!b.toPay || !when) {
    const paid = b.toPay === 0;
    return (
      <span className={cn(place, "flex items-center gap-1 text-sm whitespace-nowrap text-muted")}>
        {paid && <Check aria-hidden className="size-4 shrink-0" />}
        {paid ? fill(p.paid, { amount: formatRs(b.rentalFee) }) : formatRs(b.rentalFee)}
      </span>
    );
  }
  return (
    <span className={cn(place, "flex flex-col items-end self-baseline", wide && "min-[768px]:self-center")}>
      <span className={cn("font-semibold whitespace-nowrap", wide && "min-[768px]:text-xl min-[768px]:leading-7 min-[768px]:font-bold")}>{fill(p.pay, { amount: formatRs(b.toPay) })}</span>
      <span className="text-sm whitespace-nowrap text-muted">
        {p.when[when]}
        {wide && b.toPay < b.rentalFee && <span className="hidden min-[768px]:inline"> · {fill(p.partPaid, { amount: formatRs(b.rentalFee - b.toPay) })}</span>}
      </span>
    </span>
  );
}

/** The date that matters next, in words: collect, then return. Ended bookings keep the plain range. */
function Dates({ b }: { b: MyBooking }) {
  const p = getMessages().cart.placed;
  const from = formatDayTime(new Date(b.pickupAt));
  const to = formatDayTime(new Date(b.returnAt));
  if (b.kind === "overdue") return fill(p.wasDue, { when: to });
  if (b.kind === "missed") return fill(p.pickupWas, { when: from });
  if (b.kind === "out") return <span className="font-medium text-ink">{fill(p.returnBy, { when: to })}</span>;
  if (b.kind === "waiting" || b.kind === "booked")
    return (
      <span className="flex flex-wrap gap-x-4">
        <span className="font-medium whitespace-nowrap text-ink">{fill(p.collect, { when: from })}</span>
        <span className="whitespace-nowrap">{fill(p.return, { when: to })}</span>
      </span>
    );
  return `${from} – ${to}`;
}

/** The gear in few words; the full list is read out. */
function Gear({ items: [first = "", ...others] }: { items: string[] }) {
  return (
    <>
      {first}
      {others.length > 0 && (
        <>
          <span aria-hidden className="whitespace-nowrap"> {fill(getMessages().cart.placed.more, { n: others.length })}</span>
          <span className="sr-only">, {others.join(", ")}</span>
        </>
      )}
    </>
  );
}

function StatusTag({ b, className }: { b: MyBooking; className?: string }) {
  const t = getMessages().booking;
  return (
    <>
      <StatusLabel {...STATUS_LOOK[b.kind]} className={cn("whitespace-nowrap", className)}>
        {b.kind === "missed" ? t.missed : t.statusTag[b.kind === "overdue" ? "overdue" : b.status]}
      </StatusLabel>
      {b.late && <span className={cn("text-sm font-semibold whitespace-nowrap tabular", TONE_TEXT[STATUS_LOOK[b.kind].tone])}>{b.late}</span>}
    </>
  );
}

/**
 * While a new booking is being put together (owner, 26 Dec): gear first, then the one date that matters next. No place, and no
 * tag for "Booked" and "With you", because "Collect" and "Return by" already say it; every other status keeps its tag.
 * On the right only what is still to do; paid is one quiet word.
 */
function CompactRow({ b }: { b: MyBooking }) {
  const p = getMessages().cart.placed;
  const when = PAY_WHEN[b.status];
  const [big, ...small] =
    b.kind === "overdue"
      ? [p.returnNow, b.lateFee ? fill(p.lateFee, { amount: formatRs(b.lateFee) }) : null, b.toPay ? fill(p.rentalToPay, { amount: formatRs(b.toPay) }) : null]
      : b.kind === "missed"
        ? [fill(p.callUs, { phone: business.phoneDisplay }), p.newTime]
        : b.toPay && when
          ? [fill(p.pay, { amount: formatRs(b.toPay) }), p.when[when]]
          : [null];
  const next =
    b.kind === "booked" || b.kind === "waiting" ? (
      fill(p.collect, { when: formatDayTime(new Date(b.pickupAt)) })
    ) : b.kind === "out" ? (
      fill(p.returnBy, { when: formatDayTime(new Date(b.returnAt)) })
    ) : (
      <Dates b={b} />
    );
  return (
    <>
      {b.kind !== "booked" && b.kind !== "out" && (
        <span className="col-span-2 flex flex-wrap items-center gap-x-2">
          <StatusTag b={b} className="px-1.5 py-0.5 text-xs" />
        </span>
      )}
      {/* Pairs that share a line: gear with what to pay, date with how. On a narrow phone the note drops under the date, whole. */}
      <span className="flex min-w-0 flex-col">
        <span className="flex items-baseline justify-between gap-x-3">
          <span className="min-w-0 font-semibold break-words">
            <Gear items={b.items} />
          </span>
          {big && <span className="shrink-0 font-semibold whitespace-nowrap tabular">{big}</span>}
          {!big && b.toPay === 0 && (
            <span className="flex shrink-0 items-center gap-1 text-sm whitespace-nowrap text-muted">
              <Check aria-hidden className="size-4 shrink-0" />
              {p.paidShort}
            </span>
          )}
        </span>
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-muted tabular">
          <span>{next}</span>
          {small.filter(Boolean).length > 0 && (
            <span className="ml-auto flex flex-col items-end text-right">
              {small.filter(Boolean).map((line) => (
                <span key={line}>{line}</span>
              ))}
            </span>
          )}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
    </>
  );
}

/**
 * One order on every width (owner, 25 Dec): status, gear (the largest words), dates, place. What to do is on the right:
 * beside the place on phones, in the middle of the right side with `wide` from 768px.
 * The status is the same tag the shop sees (status-look). The full gear list and booking number are on the booking's own page.
 */
function Row({ b, again = false, wide = false, compact = false }: { b: MyBooking; again?: boolean; wide?: boolean; compact?: boolean }) {
  const t = getMessages();
  return (
    <li>
      <Link
        href={`/booking/${b.code}${b.k ? `?k=${b.k}` : ""}`}
        className={cn(
          "grid items-center gap-y-1 px-3 outline-offset-[-2px] hover:bg-hover",
          compact ? "grid-cols-[minmax(0,1fr)_auto] gap-x-2 py-2 sm:px-4" : "grid-cols-[auto_minmax(0,1fr)] gap-x-2 py-3",
          wide && !compact && "min-[768px]:grid-cols-[minmax(0,1fr)_auto_auto] min-[768px]:gap-x-4 min-[768px]:px-4",
        )}
      >
        {compact ? (
          <CompactRow b={b} />
        ) : (
          <>
            <span className={cn("col-span-2 flex flex-wrap items-center gap-x-2 gap-y-1", wide && "min-[768px]:col-span-1")}>
              <StatusTag b={b} className="max-sm:px-1.5 max-sm:py-0.5 max-sm:text-xs" />
              <ChevronRight aria-hidden className={cn("ml-auto size-4 shrink-0 text-muted", wide && "min-[768px]:hidden")} />
            </span>
            {wide && <ChevronRight aria-hidden className="hidden size-4 shrink-0 text-muted min-[768px]:col-start-3 min-[768px]:row-span-4 min-[768px]:row-start-1 min-[768px]:block" />}
            <span className={cn("col-span-2 min-w-0 text-lg leading-6 font-semibold break-words", wide && "min-[768px]:col-span-1 min-[768px]:col-start-1")}>
              <Gear items={b.items} />
            </span>
            <span className={cn("col-span-2 text-sm text-muted tabular", wide && "min-[768px]:col-span-1 min-[768px]:col-start-1")}>
              <Dates b={b} />
            </span>
            <span className={cn("self-baseline text-sm text-muted", wide && "min-[768px]:col-start-1")}>{b.place}</span>
            <Action b={b} wide={wide} />
          </>
        )}
      </Link>
      {(again || b.status === "returned") && (
        <form action={bookAgain.bind(null, b.code)} className={cn("px-3 pb-1", compact && "sm:px-4", wide && "min-[768px]:px-4")}>
          <button type="submit" aria-label={`${t.booking.bookAgain}: ${b.items.join(", ")}`} className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
            <RotateCcw aria-hidden className="size-4 shrink-0" />
            {t.booking.bookAgain}
          </button>
        </form>
      )}
    </li>
  );
}
