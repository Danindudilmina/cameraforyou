import { Suspense } from "react";
import type { Metadata } from "next";
import { CalendarPlus, CircleAlert, MapPin, MessageCircle } from "lucide-react";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { business, whatsappLink } from "@/config/business";
import { formatDayTime, formatRs } from "@/lib/format";
import { getBookingSettings } from "@/lib/booking/quote";
import {
  CUSTOMER_CANCELLABLE,
  canViewBooking,
  itemLines,
  loadBooking,
  paidAdvance,
  refundIfCancelled,
  type BookingStatus,
} from "@/lib/booking/service";
import { MoneySummary } from "@/components/booking/MoneySummary";
import { ConfirmedLens } from "@/components/booking/LensRing";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { BankPay } from "@/components/site/BankPay";
import { CancelBooking } from "@/components/site/CancelBooking";
import { PageLoading } from "@/components/site/PageLoading";
import { ButtonLink } from "@/components/ui/Button";

// A private, per-person page: it is allowed to wait for its data.
export const instant = false;
export const metadata: Metadata = { title: "Your booking", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function BookingPage({ params, searchParams }: PageProps<"/booking/[code]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Booking params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const ENDED: BookingStatus[] = ["expired", "rejected", "cancelled", "no_show", "closed"];
const tone = (s: BookingStatus) => (s === "confirmed" || s === "picked_up" || s === "closed" ? "success" : ENDED.includes(s) ? "neutral" : "info");

async function Booking({ params, searchParams }: PageProps<"/booking/[code]">) {
  const t = getMessages();
  const bt = t.booking;
  const { code } = await params;
  const sp = await searchParams;
  const k = typeof sp.k === "string" ? sp.k : null;
  const b = await loadBooking(code.toUpperCase());
  const who = b ? await canViewBooking(b, k) : null;
  if (!b || !who) {
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-8 pb-10">
        <p className="flex items-start gap-2 font-medium">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
          {bt.notFound}
        </p>
        <a href={whatsappLink()} className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
          <MessageCircle aria-hidden className="size-5" />
          {bt.whatsapp}
        </a>
      </div>
    );
  }

  const settings = await getBookingSettings();
  const s = b.status;
  const paid = paidAdvance(b);
  const deadline = s === "awaiting_payment" ? b.paymentDueAt : b.holdExpiresAt;
  const done = sp.done === "1";
  const nextText =
    s === "awaiting_review"
      ? fill(bt.next.awaiting_review, { time: deadline ? formatDayTime(new Date(deadline)) : "" })
      : s === "awaiting_payment"
        ? fill(bt.next.awaiting_payment, { amount: formatRs(b.advance - paid), time: deadline ? formatDayTime(new Date(deadline)) : "" })
        : s === "confirmed"
          ? fill(bt.next.confirmed, { date: formatDayTime(new Date(b.pickupAt)), place: b.location.name, deposit: formatRs(b.depositTotal) })
          : (bt.next as Record<string, string>)[s] ?? null;

  const bank = settings.bank;
  const bankReady = Boolean(bank.account_number && bank.account_name && bank.bank);
  const canCancel = CUSTOMER_CANCELLABLE.includes(s) && who !== "staff";
  const refund = refundIfCancelled(b, settings);
  const sortedTiers = [...settings.cancellation].sort((a, c) => a.min_hours_before - c.min_hours_before);
  const noRefundHours = sortedTiers.find((x) => x.refund_percent > 0)?.min_hours_before ?? 0;
  const refundText =
    refund.paid === 0
      ? bt.cancelNothingPaid
      : refund.amount === 0
        ? fill(bt.cancelNoRefund, { amount: formatRs(refund.paid), hours: noRefundHours })
        : refund.percent === 100
          ? fill(bt.cancelRefund, { amount: formatRs(refund.amount) })
          : fill(bt.cancelPartial, { amount: formatRs(refund.amount), percent: refund.percent, paid: formatRs(refund.paid) });
  const kParam = k ? `?k=${encodeURIComponent(k)}` : "";
  const showBring = ["awaiting_review", "awaiting_payment", "payment_review", "confirmed"].includes(s);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 pt-6 pb-10 sm:px-6 md:pt-10">
      {/* One large status, one next action */}
      <section className="flex flex-col gap-3">
        {done && s === "confirmed" && <ConfirmedLens size={72} />}
        <p className="text-sm text-muted">
          {bt.code} <span className="font-semibold tracking-wide text-ink">{b.code}</span>
        </p>
        <h1 className="text-3xl font-bold">{done && s === "awaiting_review" ? bt.thanksRequest : bt.statusHeading[s]}</h1>
        {done && s === "awaiting_review" && (
          <StatusLabel tone={tone(s)} className="self-start">
            {bt.statusHeading[s]}
          </StatusLabel>
        )}
        {nextText && <p className="text-lg">{nextText}</p>}
        {(s === "rejected" || s === "cancelled") && b.statusReason && <p className="text-muted">{fill(bt.reason, { reason: b.statusReason })}</p>}
        {b.isDemo && <p className="text-sm text-muted">{t.site.demoNotice}</p>}
      </section>

      {s === "awaiting_payment" &&
        (bankReady ? (
          <BankPay
            code={b.code}
            k={k}
            rows={[
              { label: bt.amount, value: formatRs(b.advance - paid), copy: true },
              { label: bt.accountNumber, value: bank.account_number, copy: true },
              { label: bt.accountName, value: bank.account_name },
              { label: bt.bankName, value: bank.bank },
              ...(bank.branch ? [{ label: bt.bankBranch, value: bank.branch }] : []),
              { label: bt.reference, value: b.code, copy: true },
            ]}
          />
        ) : (
          <p className="rounded-card border border-line bg-surface p-4">{bt.bankMissing}</p>
        ))}

      <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
        <h2 className="font-semibold">{bt.items}</h2>
        <ul className="flex flex-col gap-1">
          {itemLines(b).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-muted">{bt.pickup}</dt>
          <dd className="tabular">{formatDayTime(new Date(b.pickupAt))}</dd>
          <dt className="text-muted">{bt.return}</dt>
          <dd className="tabular">{formatDayTime(new Date(b.returnAt))}</dd>
          <dt className="text-muted">{bt.place}</dt>
          <dd>{b.location.name}</dd>
        </dl>
        {business.mapUrl && (
          <a href={business.mapUrl} className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
            <MapPin aria-hidden className="size-5" />
            {bt.map}
          </a>
        )}
        {!ENDED.includes(s) && (
          <a href={`/booking/${b.code}/calendar${kParam}`} className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
            <CalendarPlus aria-hidden className="size-5" />
            {bt.addCalendar}
          </a>
        )}
      </section>

      {showBring && (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">{bt.bring}</h2>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            <li>{bt.bringId}</li>
            <li>{fill(bt.bringDeposit, { deposit: formatRs(b.depositTotal) })}</li>
            <li>{fill(bt.bringBalance, { balance: formatRs(b.rentalFee - b.advance) })}</li>
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
        <h2 className="font-semibold">{bt.priceTitle}</h2>
        <MoneySummary
          days={b.chargedDays}
          rentalFee={b.rentalFee}
          discount={b.discount}
          advance={b.advance}
          advancePercent={settings.advance.percent}
          depositTotal={b.depositTotal}
          paid={paid}
        />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">{bt.timeline}</h2>
        <ol className="flex flex-col gap-2 border-l-2 border-line pl-4">
          {b.events.map((e, i) => (
            <li key={i} className="flex flex-col">
              <span className="font-medium">{bt.events[e.toStatus]}</span>
              <span className="text-sm text-muted tabular">{formatDayTime(new Date(e.createdAt))}</span>
            </li>
          ))}
        </ol>
      </section>

      <ButtonLink href={whatsappLink(fill(bt.whatsappMessage, { code: b.code }))} variant="secondary">
        <MessageCircle aria-hidden className="size-5" />
        {bt.whatsapp}
      </ButtonLink>
      {canCancel && <CancelBooking code={b.code} k={k} refundText={refundText} />}
    </div>
  );
}
