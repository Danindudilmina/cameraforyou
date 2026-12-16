import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { getMessages } from "@/i18n";
import { plural } from "@/i18n/fill";
import { formatRs } from "@/lib/format";
import { getChosenDates, getChosenPlace } from "@/lib/catalogue/data";
import { getCartLines, quoteCart } from "@/lib/booking/quote";
import { getSignedInCustomer, getSignedInUser } from "@/lib/customer";
import { needsIdUpload, needsReview } from "@/lib/booking/service";
import { displayPhone } from "@/lib/booking/rules";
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
  const [cart, dates, user, customer, place] = await Promise.all([getCartLines(), getChosenDates(), getSignedInUser(), getSignedInCustomer(), getChosenPlace()]);
  if (!cart.length || !dates) redirect("/cart");
  const quote = await quoteCart(cart, dates);
  if (!quote.allFree) redirect("/cart");
  const isNew = !customer || needsReview(customer);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 pt-4 pb-6 sm:px-6 md:pt-8">
      <Link href="/cart" className="-ml-2 flex min-h-11 items-center gap-2 self-start rounded-card px-2 font-medium hover:bg-off-white">
        <ArrowLeft aria-hidden className="size-5" />
        {t.cart.title}
      </Link>
      <CheckoutSteps current="details" withId={!customer || needsIdUpload(customer)} />
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">{t.checkout.details.title}</h1>
        <p className="text-sm text-muted tabular">
          {plural(t.cart.itemCount, quote.lines.reduce((n, l) => n + l.qty, 0))}, {plural(t.common.days, quote.days)}, {formatRs(quote.rentalFee)}
        </p>
      </div>
      {isNew && (
        <p className="flex items-start gap-2 rounded-card bg-magenta-tint p-3 font-medium">
          <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-magenta-dark" />
          {t.checkout.firstBooking}
        </p>
      )}
      <DetailsForm
        signedInEmail={user && customer ? customer.email : null}
        initial={{ fullName: customer?.fullName ?? "", phone: customer ? displayPhone(customer.phone) : "" }}
        place={place.name}
      />
    </div>
  );
}
