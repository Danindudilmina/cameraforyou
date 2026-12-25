import { Suspense } from "react";
import { WhatsAppIcon } from "@/components/layout/icons";
import type { Metadata } from "next";
import { CalendarPlus, ChevronDown, CircleAlert, MapPin, Phone } from "lucide-react";
import { BackLink } from "@/components/layout/trail";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { business, whatsappLink } from "@/config/business";
import { waReady } from "@/lib/messages/whatsapp";
import { KeepLink, SaveToPhone } from "@/components/site/KeepLink";
import { colomboLocalInput, depositText, formatDayTime, formatRs } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { ExtendRequest } from "@/components/site/ExtendRequest";
import { PaymentWatch } from "@/components/site/PaymentWatch";
import { cn } from "@/lib/cn";
import QRCode from "qrcode";
import { bookingUrl, shareUrl, siteUrl } from "@/lib/booking/token";
import { payhereConfig } from "@/lib/payments/payhere";
import { FileText } from "lucide-react";
import { getBookingSettings } from "@/lib/booking/quote";
import { agreedCancellation, pendingSlip, CUSTOMER_CANCELLABLE, canViewBooking, itemLines, loadBooking, paidAdvance, refundIfCancelled, type BookingStatus } from "@/lib/booking/service";
import { STATUS_LOOK, TONE_TEXT, statusKind } from "@/lib/booking/status-look";
import { EventTimeline } from "@/components/booking/EventTimeline";
import { MoneySummary } from "@/components/booking/MoneySummary";
import { PaymentList } from "@/components/booking/PaymentList";
import { bookingBreakdown, staffDiscount } from "@/lib/booking/breakdown";
import { moneyState } from "@/lib/booking/counter";
import { returnQuote } from "@/lib/booking/handover";
import { ConfirmedLens } from "@/components/booking/LensRing";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { BankPay } from "@/components/site/BankPay";
import { CancelBooking } from "@/components/site/CancelBooking";
import { PageLoading } from "@/components/site/PageLoading";
import { ButtonLink } from "@/components/ui/Button";
import { getFeatures } from "@/lib/features";
import { firstName } from "@/lib/reviews";
import { ReviewForm } from "@/components/site/ReviewForm";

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
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-12">
        <h1 className="text-3xl font-bold">{bt.notFoundTitle}</h1>
        <p className="flex items-start gap-2 font-medium">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
          {bt.notFound}
        </p>
        <a href={whatsappLink()} className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
          <WhatsAppIcon className="size-5" />
          {bt.whatsapp}
        </a>
      </div>
    );
  }

  const settings = await getBookingSettings();
  const s = b.status;
  const kind = statusKind(b, settings.graceHours, new Date());
  const missed = kind === "missed";
  const look = STATUS_LOOK[kind];
  const cardReady = settings.payhereEnabled && payhereConfig() !== null;
  const paid = paidAdvance(b);
  // Paid, being checked and still to pay, from the payments themselves (also right after pickup).
  const { rentalPaid, rentalOwed } = moneyState(b.rentalFee, b.payments);
  const over = ["expired", "rejected", "cancelled", "no_show"].includes(s);
  const checking = over ? 0 : Math.min(rentalOwed, pendingSlip(b)?.amount ?? 0);
  const payNow = s === "awaiting_payment" ? Math.min(rentalOwed - checking, Math.max(0, b.advance - paid)) : 0;
  const payLater = over ? 0 : rentalOwed - checking - payNow;
  const bringRental = s === "confirmed" ? payLater : b.rentalFee - b.advance;
  const deadline = s === "awaiting_payment" ? b.paymentDueAt : b.holdExpiresAt;
  const done = sp.done === "1";
  const nextText =
    s === "awaiting_review"
      ? fill(bt.next.awaiting_review, { time: deadline ? formatDayTime(new Date(deadline)) : "" })
      : s === "awaiting_payment"
        ? fill(bt.next.awaiting_payment, { amount: formatRs(b.advance - paid), time: deadline ? formatDayTime(new Date(deadline)) : "" })
        : missed
          ? fill(bt.missedText, { when: formatDayTime(new Date(b.pickupAt)), place: b.location.name })
        : s === "confirmed"
          ? fill(bt.next.confirmed, { date: formatDayTime(new Date(b.pickupAt)), place: b.location.name, deposit: depositText(b.depositTotal) })
          : s === "expired" && pendingSlip(b)
            ? bt.next.expired_paid
          : ((bt.next as Record<string, string>)[s] ?? null);

  const bank = settings.bank;
  const bankReady = Boolean(bank.account_number && bank.account_name && bank.bank);
  const canCancel = CUSTOMER_CANCELLABLE.includes(s) && who !== "staff";
  const refund = refundIfCancelled(b, settings);
  const sortedTiers = [...agreedCancellation(b, settings)].sort((a, c) => a.min_hours_before - c.min_hours_before);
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
  const db = createAdminClient();
  const [{ data: ext }, { data: pickupDoc }] = await Promise.all([
    db.from("extension_requests").select("new_return_at").eq("booking_id", b.id).eq("status", "pending").maybeSingle(),
    db.from("handovers").select("agreement_pdf_path").eq("booking_id", b.id).eq("kind", "pickup").maybeSingle(),
  ]);
  const charges = b.payments.filter((p) => p.status === "confirmed" && (p.kind === "late_fee" || p.kind === "damage_charge"));
  const depositBack = b.payments.filter((p) => p.kind === "deposit_out");
  const overdue = kind === "overdue";
  // The same sum staff see at the return, worked out for this moment.
  const late = overdue ? (await returnQuote(b, new Date())).late : null;
  const refunds = b.payments.filter((p) => p.kind === "refund" && p.method !== "adjustment" && p.status !== "rejected");
  const refundTotal = formatRs(refunds.reduce((n, p) => n + p.amount, 0));
  const refundLine = refunds.length ? fill(refunds.some((p) => p.status === "pending") ? bt.refund.due : bt.refund.sent, { amount: refundTotal })
    : s !== "cancelled" ? null
    : rentalPaid > 0 ? bt.refund.none : bt.cancelNothingPaid;
  const canExtend = (s === "confirmed" || s === "picked_up") && who !== "staff" && !ext;
  // Customer-started chat first: we only send WhatsApp updates once their own message has reached us.
  const waStart =
    who !== "staff" &&
    !b.customer.isDemo &&
    b.customer.whatsappOptIn &&
    !["cancelled", "rejected", "closed", "expired", "no_show"].includes(s) &&
    !(await waReady(b.customer.phone));
  const waMain = s === "confirmed" && !missed;
  const extendForm = canExtend ? <ExtendRequest code={b.code} k={k} current={colomboLocalInput(new Date(b.returnAt))} currentLabel={formatDayTime(new Date(b.returnAt))} /> : null;
  // Also after the first visit (owner, 24 Dec 2026): the link opens the booking on another device.
  const keepLink = who !== "staff" && !ENDED.includes(s) ? <KeepLink url={(who === "number" ? shareUrl : bookingUrl)(b.code, b.id)} phoneDigits={b.customer.phone.replace(/\D/g, "")} /> : null;
  const counterQr =
    s === "confirmed" || s === "picked_up"
      ? await QRCode.toString(`${siteUrl()}/admin/bookings/${b.code}`, { type: "svg", margin: 2, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } })
      : "";

  return (
    // Phone: one column. Tablet and computer: the booking on the left, money and changes on the right.
    <div className="mx-auto grid w-full max-w-xl items-start gap-4 px-4 pt-4 pb-10 sm:px-6 min-[768px]:max-w-content min-[768px]:grid-cols-[minmax(0,1fr)_320px] min-[768px]:grid-rows-[auto_1fr] md:grid-cols-[minmax(0,1fr)_400px] md:gap-x-8 md:gap-y-6 md:pt-8">
      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
      {!done && <BackLink href="/cart" label={t.nav.booking} onlyIfCameFrom className="-mb-2 self-start md:-mb-4 hover:bg-hover" />}
      {/* One large status, one next action */}
      <section className="flex flex-col gap-3">
        {done && s === "confirmed" && <ConfirmedLens size={72} />}
        <p className="text-sm text-muted">
          {bt.code} <span className="font-semibold tracking-wide text-ink">{b.code}</span>
        </p>
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          {/* The status icon in the same colour as the list and the shop's screens. */}
          {!done && <look.Icon aria-hidden className={cn("size-7 shrink-0", TONE_TEXT[look.tone])} />}
          {done && s === "awaiting_review" ? bt.thanksRequest : kind === "overdue" ? bt.overdue : missed ? bt.missed : bt.statusHeading[s]}
        </h1>
        {done && s === "awaiting_review" && (
          <StatusLabel {...look} className="self-start">
            {bt.statusHeading[s]}
          </StatusLabel>
        )}
        {nextText && <p className="text-lg">{nextText}</p>}
        {refundLine && <p className="text-lg">{refundLine}</p>}
        {overdue && (
          <>
            <p className="text-lg">{fill(bt.overdueText, { when: formatDayTime(new Date(b.returnAt)), place: b.location.name })}</p>
            {late && late.fee > 0 && <p className="font-medium tabular">{fill(bt.lateSoFar, { fee: formatRs(late.fee) })}</p>}
            <ButtonLink href={`tel:${business.phoneE164}`} size="lg">
              <Phone aria-hidden className="size-5" />
              {fill(t.nav.call, { phone: business.phoneDisplay })}
            </ButtonLink>
          </>
        )}
        {missed && (
          <ButtonLink href={`tel:${business.phoneE164}`} size="lg">
            <Phone aria-hidden className="size-5" />
            {fill(t.nav.call, { phone: business.phoneDisplay })}
          </ButtonLink>
        )}
        {(s === "rejected" || s === "cancelled") && b.statusReason && <p className="text-muted">{fill(bt.reason, { reason: b.statusReason })}</p>}
        {b.isDemo && <p className="text-sm text-muted">{t.site.demoNotice}</p>}
      </section>

      {overdue && extendForm}
      {s === "awaiting_payment" && sp.card === "1" && <PaymentWatch text={bt.card.checking} />}
      {s === "awaiting_payment" && cardReady && (
        <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
          <h2 className="font-semibold">{bt.card.title}</h2>
          <p className="text-muted">{bt.card.intro}</p>
          <a
            href={`/booking/${b.code}/pay${kParam}`}
            className={cn(
              "flex min-h-13 items-center justify-center rounded-card px-4 font-semibold",
              bankReady ? "border-2 border-ink bg-surface text-ink hover:bg-hover" : "bg-magenta text-white hover:bg-magenta-dark",
            )}
          >
            {fill(bt.card.button, { amount: formatRs(b.advance - paid) })}
          </a>
        </section>
      )}
      {s === "awaiting_payment" && cardReady && bankReady && <h2 className="font-semibold">{bt.card.or}</h2>}
      {s === "awaiting_payment" &&
        (bankReady ? (
          <BankPay
            code={b.code}
            k={k}
            rows={[
              { label: bt.amount, value: formatRs(b.advance - paid), copy: true },
              { label: bt.accountNumber, value: bank.account_number, copy: true },
              { label: bt.accountName, value: bank.account_name, copy: true },
              { label: bt.bankName, value: bank.bank, copy: true },
              ...(bank.branch ? [{ label: bt.bankBranch, value: bank.branch, copy: true }] : []),
              { label: bt.reference, value: b.code, copy: true },
            ]}
          />
        ) : (
          <p className="rounded-card border border-line bg-surface p-4">{bt.bankMissing}</p>
        ))}

      {/* What to do about the booking comes first, then WhatsApp updates and the link. */}
      {waStart && (
        <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
          <h2 className="font-semibold">{bt.waStartTitle}</h2>
          <p className="text-muted">{b.customer.email ? bt.waStartText : bt.waStartTextNoEmail}</p>
          {/* The next step once booked (WhatsApp audit, 20 Dec 2026): the customer starts the chat. Solid only when the page has no payment step. */}
          <ButtonLink
            href={whatsappLink(fill(bt.waStartMessage, { code: b.code }))}
            variant={waMain ? "primary" : "secondary"}
            size={waMain ? "lg" : undefined}
            className={waMain ? "w-full" : "self-start"}
          >
            <WhatsAppIcon className="size-5" />
            {bt.waStartButton}
          </ButtonLink>
        </section>
      )}

      {who === "link" && k && <SaveToPhone code={b.code} k={k} />}
      {done && keepLink}

      {(s === "confirmed" || s === "picked_up") && who !== "staff" && (
        // Shown at the counter: it only identifies the booking to signed-in staff.
        <section className="flex items-center gap-4 rounded-card border border-line bg-surface p-4">
          <div className="w-28 shrink-0 bg-white p-1" dangerouslySetInnerHTML={{ __html: counterQr }} />
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="font-semibold">{bt.counterQr}</h2>
            <p className="font-heading text-2xl font-bold tracking-wide whitespace-nowrap tabular">
              <span className="sr-only">{bt.counterCodeLabel} </span>
              {b.code}
            </p>
            <p className="text-sm text-muted">{bt.counterQrHint}</p>
          </div>
        </section>
      )}
      {!done && keepLink}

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
        {showBring && (
          <div className="mt-1 flex flex-col gap-1 border-t border-line pt-3">
            <h3 className="font-semibold">{bt.bring}</h3>
            <ul className="flex list-disc flex-col gap-1 pl-5">
              <li>{bt.bringId}</li>
              {b.depositTotal > 0 && <li>{fill(bt.bringDeposit, { deposit: formatRs(b.depositTotal) })}</li>}
              {bringRental > 0 && <li>{fill(bt.bringBalance, { balance: formatRs(bringRental) })}</li>}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap gap-x-4">
        {b.location.mapUrl && (
          <a href={b.location.mapUrl} className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
            <MapPin aria-hidden className="size-5" />
            {bt.map}
          </a>
        )}
        {pickupDoc?.agreement_pdf_path && who !== "number" && (
          <a href={`/booking/${b.code}/agreement${kParam}`} className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
            <FileText aria-hidden className="size-5" />
            {bt.agreement}
          </a>
        )}
        {!ENDED.includes(s) && (
          <a href={`/booking/${b.code}/calendar${kParam}`} className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
            <CalendarPlus aria-hidden className="size-5" />
            {bt.addCalendar}
          </a>
        )}
        </div>
      </section>

      </div>

      <div className="flex min-w-0 flex-col gap-4 min-[768px]:sticky min-[768px]:top-20 min-[768px]:row-span-2 md:gap-6">
      <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
        <h2 className="font-semibold">{bt.priceTitle}</h2>
        <MoneySummary
          days={b.chargedDays}
          rentalFee={b.rentalFee}
          discount={b.discount}
          staffDiscount={staffDiscount(b)}
          advance={b.advance}
          advancePercent={settings.advance.percent}
          depositTotal={over ? 0 : b.depositTotal}
          coupon={b.coupon}
          breakdown={bookingBreakdown(b)}
          account={{
            paid: rentalPaid,
            checking,
            now: payNow,
            later: payLater,
            laterLabel: s === "confirmed" || payNow > 0 ? t.cart.leftAtPickup : t.cart.leftToPay,
            settled: !over && rentalOwed === 0,
          }}
        />
        <PaymentList payments={b.payments} />
      </section>

      {ext && (
        <p className="rounded-card border border-info/40 bg-info-tint p-4 font-medium text-info">{fill(bt.extend.sent, { when: formatDayTime(new Date(ext.new_return_at)) })}</p>
      )}
      {!overdue && extendForm}
      {(s === "returned" || s === "closed") && (depositBack.length > 0 || charges.length > 0) && (
        <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
          <h2 className="font-semibold">{depositBack.length > 0 ? bt.settlementTitle : bt.charged}</h2>
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 tabular">
            {charges.map((p) => (
              <div key={p.id} className="contents">
                <dt>{p.note?.replace(" (from deposit)", "") ?? bt.charged}</dt>
                <dd className="text-right">{formatRs(p.amount)}</dd>
              </div>
            ))}
            {depositBack.map((p) => (
              <div key={p.id} className="contents font-semibold">
                <dt>{p.status === "pending" ? bt.settlementOwed : bt.settlementBack}</dt>
                <dd className="text-right">{formatRs(p.amount)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      </div>

      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
      {s === "closed" && (await getFeatures()).reviews && (
        <div id="review" className="scroll-mt-20">
          <ReviewCard bookingId={b.id} code={b.code} k={k} fullName={b.customer.fullName} />
        </div>
      )}

      <details className="group rounded-card border border-line bg-surface">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 font-semibold [&::-webkit-details-marker]:hidden">
          {bt.timeline}
          <ChevronDown aria-hidden className="size-5 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="border-t border-line p-4">
          <EventTimeline events={b.events} deposit={b.depositTotal} />
        </div>
      </details>

      {/* One WhatsApp button in the page: this one, or the "updates" card above. */}
      {!waStart && (
        <ButtonLink href={whatsappLink(fill(bt.whatsappMessage, { code: b.code }))} variant="secondary">
          <WhatsAppIcon className="size-5" />
          {bt.whatsapp}
        </ButtonLink>
      )}
      {canCancel && <CancelBooking code={b.code} k={k} refundText={refundText} />}
      </div>
    </div>
  );
}

/** "How was it?" once the booking is closed: the form, or where their review stands. */
async function ReviewCard({ bookingId, code, k, fullName }: { bookingId: string; code: string; k: string | null; fullName: string }) {
  const t = getMessages().reviews;
  const { data } = await createAdminClient().from("reviews").select("status").eq("booking_id", bookingId).maybeSingle();
  if (data) return <p className="rounded-card border border-line bg-surface p-4">{data.status === "approved" ? t.published : t.waiting}</p>;
  return <ReviewForm code={code} k={k} firstName={firstName(fullName)} />;
}
