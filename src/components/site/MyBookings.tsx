import Link from "next/link";
import { Check, ChevronDown, ChevronRight, RotateCcw } from "lucide-react";
import { bookAgain } from "@/app/(site)/account/actions";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { business } from "@/config/business";
import { getMessages } from "@/i18n";
import { fill, plural } from "@/i18n/fill";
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

/** The next thing on the calendar among these: a pickup, or gear to bring back. */
function nextUp(list: MyBooking[]) {
  const p = getMessages().cart.placed;
  const [first] = list
    .filter((b) => b.kind === "booked" || b.kind === "waiting" || b.kind === "out")
    .map((b) => (b.kind === "out" ? { at: new Date(b.returnAt), text: p.nextReturn } : { at: new Date(b.pickupAt), text: p.nextCollect }))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  return first ? fill(first.text, { when: formatDayTime(first.at) }) : null;
}

/**
 * While a new booking is being put together (owner, 26 Dec): the bookings already placed fold into one line, so the new one
 * gets the attention. Late gear and a missed pickup are never hidden: they stay above it.
 */
export function FoldedBookings({ current, past, byNumber, wide = false }: { current: MyBooking[]; past: MyBooking[]; byNumber: boolean; wide?: boolean }) {
  const t = getMessages().cart.placed;
  const urgent = current.filter((b) => b.kind === "overdue" || b.kind === "missed");
  const rest = current.filter((b) => !urgent.includes(b));
  const next = nextUp(rest);
  return (
    <div className="flex flex-col gap-3">
      {urgent.length > 0 && (
        <>
          <h2 className="text-xl font-bold">{t.title}</h2>
          <MyBookings current={urgent} past={[]} byNumber wide={wide} />
        </>
      )}
      {(rest.length > 0 || past.length > 0) && (
        <details className="group">
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-card border border-line bg-surface px-4 py-2 hover:bg-hover [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold">{rest.length ? plural(t.others, rest.length) : plural(t.pastOnly, past.length)}</span>
              {next && <span className="text-sm text-muted tabular">{next}</span>}
            </span>
            <span className="font-medium underline underline-offset-4 group-open:hidden">{t.show}</span>
            <span className="hidden font-medium underline underline-offset-4 group-open:inline">{t.hide}</span>
            <ChevronDown aria-hidden className="size-5 shrink-0 max-sm:hidden text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <div className="pt-3">
            <MyBookings current={rest} past={past} byNumber={byNumber} wide={wide} />
          </div>
        </details>
      )}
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

/**
 * One order on every width (owner, 25 Dec): status, gear (the largest words), dates, place. What to do is on the right:
 * beside the place on phones, in the middle of the right side with `wide` from 768px.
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
          "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1 px-3 py-3 outline-offset-[-2px] hover:bg-hover",
          wide && "min-[768px]:grid-cols-[minmax(0,1fr)_auto_auto] min-[768px]:gap-x-4 min-[768px]:px-4",
        )}
      >
        <span className={cn("col-span-2 flex flex-wrap items-center gap-x-2 gap-y-1", wide && "min-[768px]:col-span-1")}>
          <StatusLabel {...STATUS_LOOK[b.kind]} className="whitespace-nowrap max-sm:px-1.5 max-sm:py-0.5 max-sm:text-xs">
            {b.kind === "missed" ? t.booking.missed : t.booking.statusTag[b.kind === "overdue" ? "overdue" : b.status]}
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
          <Dates b={b} />
        </span>
        <span className={cn("self-baseline text-sm text-muted", wide && "min-[768px]:col-start-1")}>{b.place}</span>
        <Action b={b} wide={wide} />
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
