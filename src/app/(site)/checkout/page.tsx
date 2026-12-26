import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getMessages } from "@/i18n";
import { fill, plural } from "@/i18n/fill";
import { formatDayTime, formatRs } from "@/lib/format";
import { getChosenDates, getChosenPlace } from "@/lib/catalogue/data";
import { getBookingSettings, getCartLines, quoteCart } from "@/lib/booking/quote";
import { quoteBreakdown } from "@/lib/booking/breakdown";
import { pickupAt, returnAt } from "@/lib/catalogue/dates";
import { MoneySummary } from "@/components/booking/MoneySummary";
import { CancelStarted } from "@/components/site/CancelStarted";
import { CheckoutSteps } from "@/components/site/CheckoutSteps";
import { DetailsForm } from "@/components/site/DetailsForm";
import { PageLoading } from "@/components/site/PageLoading";

export const metadata: Metadata = { title: getMessages().checkout.details.title, robots: { index: false } };

export default function CheckoutPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Details />
    </Suspense>
  );
}

async function Details() {
  const t = getMessages();
  const [cart, dates, place] = await Promise.all([getCartLines(), getChosenDates(), getChosenPlace()]);
  if (!cart.length || !dates) redirect("/cart");
  const settings = await getBookingSettings();
  const quote = await quoteCart(cart, dates, settings);
  if (!quote.allFree) redirect("/cart");

  // Phones (owner, 26 Dec 2026): the page fills the screen under the header, so the footer only comes when
  // scrolling. Continue is fixed to the bottom edge.
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-2 pb-10 max-sm:min-h-[calc(100dvh-56px)] sm:px-6 min-[768px]:max-w-[1000px] md:gap-6 md:pt-6">
      <Link href="/cart" className="-ml-2 flex min-h-11 items-center gap-2 self-start rounded-card px-2 font-medium hover:bg-hover">
        <ArrowLeft aria-hidden className="size-5" />
        {t.cart.title}
      </Link>
      <CheckoutSteps current="details" />
      <div className="grid items-start gap-x-8 gap-y-4 min-[768px]:grid-cols-[minmax(0,1fr)_320px] md:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">{t.checkout.details.title}</h1>
        <p className="text-sm text-muted tabular min-[768px]:hidden">
          {plural(t.cart.itemCount, quote.lines.reduce((n, l) => n + l.qty, 0) + quote.kits.reduce((n, l) => n + l.qty, 0))}, {plural(t.common.days, quote.days)}, {formatRs(quote.rentalFee)}. {t.checkout.details.location} {place.name}.
        </p>
      </div>
      <DetailsForm />
      <CancelStarted className="self-center" />
      </div>
      {/* Phones have the one-line version above. */}
      <aside className="sticky top-20 hidden flex-col gap-4 rounded-card border border-line bg-surface p-4 min-[768px]:flex">
        <h2 className="font-semibold">{t.cart.summary}</h2>
        <div>
          <p className="font-semibold tabular">
            {formatDayTime(pickupAt(dates))} – {formatDayTime(returnAt(dates))}
          </p>
          <p className="text-sm text-muted">{fill(t.checkout.review.pickupFrom, { place: place.name })}</p>
        </div>
        <MoneySummary
          days={quote.days}
          rentalFee={quote.rentalFee}
          discount={quote.discount}
          advance={quote.advance}
          advancePercent={settings.advance.percent}
          depositTotal={quote.depositTotal}
          coupon={quote.coupon}
          breakdown={quoteBreakdown(quote)}
          choosing={!settings.advanceOn}
        />
      </aside>
      </div>
    </div>
  );
}
