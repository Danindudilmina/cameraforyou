import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getMessages } from "@/i18n";
import { plural } from "@/i18n/fill";
import { formatRs } from "@/lib/format";
import { getChosenDates, getChosenPlace, getPlaceProblem } from "@/lib/catalogue/data";
import { getCartLines, quoteCart } from "@/lib/booking/quote";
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
  const quote = await quoteCart(cart, dates);
  if (!quote.allFree || (await getPlaceProblem(dates))) redirect("/cart");

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-2 pb-6 sm:px-6 md:pt-8">
      <Link href="/cart" className="-ml-2 flex min-h-11 items-center gap-2 self-start rounded-card px-2 font-medium hover:bg-off-white">
        <ArrowLeft aria-hidden className="size-5" />
        {t.cart.title}
      </Link>
      <CheckoutSteps current="details" />
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">{t.checkout.details.title}</h1>
        <p className="text-sm text-muted tabular">
          {plural(t.cart.itemCount, quote.lines.reduce((n, l) => n + l.qty, 0) + quote.kits.reduce((n, l) => n + l.qty, 0))}, {plural(t.common.days, quote.days)}, {formatRs(quote.rentalFee)}. {t.checkout.details.location} {place.name}.
        </p>
      </div>
      <DetailsForm />
    </div>
  );
}
