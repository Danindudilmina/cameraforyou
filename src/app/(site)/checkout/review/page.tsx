import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getMessages } from "@/i18n";
import { getPolicy } from "@/lib/policies";
import { fill } from "@/i18n/fill";
import { depositText, formatDayTime, formatRs } from "@/lib/format";
import { getCheckoutBooking } from "@/lib/booking/checkout";
import { getBookingSettings } from "@/lib/booking/quote";
import { kitGroups, needsReview } from "@/lib/booking/service";
import type { CancellationTier } from "@/lib/booking/rules";
import { MoneySummary } from "@/components/booking/MoneySummary";
import { bookingBreakdown } from "@/lib/booking/breakdown";
import { CheckoutSteps } from "@/components/site/CheckoutSteps";
import { HoldNotice } from "@/components/site/HoldNotice";
import { PageLoading } from "@/components/site/PageLoading";
import { ReviewSubmit } from "@/components/site/ReviewSubmit";
import { FoldBox } from "@/components/ui/FoldBox";
import { Markdown } from "@/components/site/Markdown";

export const metadata: Metadata = { title: getMessages().checkout.review.title, robots: { index: false } };

export default function ReviewPage({ searchParams }: PageProps<"/checkout/review">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Review searchParams={searchParams} />
    </Suspense>
  );
}

/** "More than 48 hours: full advance back..." from the tiers in Settings, in two lines when they have the usual shape. */
function cancelLines(tiers: CancellationTier[]): string[] {
  const t = getMessages().checkout.review;
  const s = [...tiers].sort((a, b) => b.min_hours_before - a.min_hours_before);
  if (s.length === 3 && s[0].refund_percent === 100 && s[1].refund_percent === 50 && s[2].refund_percent === 0) {
    return [fill(t.cancelLine1, { a: s[0].min_hours_before, b: s[1].min_hours_before }), fill(t.cancelLine2, { b: s[1].min_hours_before })];
  }
  return [t.cancelGeneric];
}

async function Review({ searchParams }: Pick<PageProps<"/checkout/review">, "searchParams">) {
  const t = getMessages();
  const r = t.checkout.review;
  const { b: code } = await searchParams;
  const [{ b, expired }, settings] = await Promise.all([getCheckoutBooking(code), getBookingSettings()]);
  const policy = await getPolicy("rental_terms");
  const terms = policy ? { body_md: policy.body, is_draft: policy.draft } : null;
  const groups = kitGroups(b);
  const review = needsReview(b.customer);
  const breakdown = bookingBreakdown(b);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-2 pb-10 sm:px-6 min-[768px]:max-w-[1000px] md:gap-6 md:pt-6">
      <Link href="/checkout" className="-ml-2 flex min-h-11 items-center gap-2 self-start rounded-card px-2 font-medium hover:bg-hover">
        <ArrowLeft aria-hidden className="size-5" />
        {t.checkout.back}
      </Link>
      <CheckoutSteps current="review" />
      <h1 className="text-3xl font-bold">{r.title}</h1>
      <HoldNotice until={b.holdExpiresAt} expired={expired} />

      {!expired && (
        <div className="grid items-start gap-x-8 gap-y-4 min-[768px]:grid-cols-[minmax(0,1fr)_320px] md:grid-cols-[minmax(0,1fr)_360px]">
          <div className="flex min-w-0 flex-col gap-4 min-[768px]:sticky min-[768px]:top-20 min-[768px]:col-start-2 min-[768px]:row-start-1">
          <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
            <div>
              <p className="font-semibold tabular">
                {formatDayTime(new Date(b.pickupAt))} – {formatDayTime(new Date(b.returnAt))}
              </p>
              <p className="text-sm text-muted">{fill(r.pickupFrom, { place: b.location.name })}</p>
            </div>
            {/* The price list below names every item; this list is only for what is inside a kit, or when there is no price list. */}
            {(groups.kits.length > 0 || !breakdown) && (
            <ul className="flex flex-col gap-2">
              {groups.kits.map((k) => (
                <li key={k.name} className="flex flex-col gap-1">
                  <p className="flex items-baseline justify-between gap-3 font-semibold">
                    <span>{k.qty > 1 ? `${k.name} × ${k.qty}` : k.name}</span>
                    <span className="tabular shrink-0">{formatRs(k.total)}</span>
                  </p>
                  <ul aria-label={fill(r.kitContains, { kit: k.name })} className="flex flex-col gap-0.5 border-l-2 border-line pl-3 text-sm text-muted">
                    {k.items.map((i) => (
                      <li key={i}>{i}</li>
                    ))}
                  </ul>
                </li>
              ))}
              {groups.rest.map((line) => (
                <li key={line} className="font-semibold">
                  {line}
                </li>
              ))}
            </ul>
            )}
          </section>

          <section className="rounded-card border border-line bg-surface p-4">
            <MoneySummary
              days={b.chargedDays}
              rentalFee={b.rentalFee}
              discount={b.discount}
              advance={b.advance}
              advancePercent={settings.advance.percent}
              depositTotal={b.depositTotal}
              coupon={b.coupon}
              breakdown={breakdown}
              choosing
            />
            {review && <p className="mt-3 font-medium">{r.nothingYet}</p>}
          </section>

          <section className="flex flex-col gap-1">
            <h2 className="font-semibold">{r.cancelTitle}</h2>
            {cancelLines(settings.cancellation).map((line) => (
              <p key={line} className="text-sm">
                {line}
              </p>
            ))}
          </section>

          </div>
          <div className="flex min-w-0 flex-col gap-4 min-[768px]:col-start-1 min-[768px]:row-start-1">
          {terms && (
            <FoldBox title={r.readTerms}>
              <div className="flex flex-col gap-2 text-sm">
                {terms.is_draft && <p className="font-medium text-muted">{r.termsDraft}</p>}
                <Markdown source={terms.body_md} />
              </div>
            </FoldBox>
          )}

          <ReviewSubmit code={b.code} rental={formatRs(b.advance)} deposit={depositText(b.depositTotal)} review={review} />
          </div>
        </div>
      )}
    </div>
  );
}
