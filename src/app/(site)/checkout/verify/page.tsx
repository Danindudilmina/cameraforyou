import { Suspense } from "react";
import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { getCheckoutBooking } from "@/lib/booking/checkout";
import { getBookingSettings } from "@/lib/booking/quote";
import { CheckoutSteps } from "@/components/site/CheckoutSteps";
import { HoldNotice } from "@/components/site/HoldNotice";
import { IdUpload } from "@/components/site/IdUpload";
import { PageLoading } from "@/components/site/PageLoading";

export const metadata: Metadata = { title: getMessages().checkout.verify.title, robots: { index: false } };

export default function VerifyPage({ searchParams }: PageProps<"/checkout/verify">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Verify searchParams={searchParams} />
    </Suspense>
  );
}

async function Verify({ searchParams }: Pick<PageProps<"/checkout/verify">, "searchParams">) {
  const t = getMessages().checkout;
  const { b: code } = await searchParams;
  const [{ b, expired }, settings] = await Promise.all([getCheckoutBooking(code), getBookingSettings()]);
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 pt-4 pb-6 sm:px-6 md:pt-8">
      <CheckoutSteps current="verify" withId />
      <h1 className="text-3xl font-bold">{t.verify.title}</h1>
      <HoldNotice until={b.holdExpiresAt} expired={expired} />
      {!expired && (
        <>
          <p>{t.verify.why}</p>
          <p className="flex items-start gap-2 rounded-card bg-off-white p-3 text-sm">
            <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
            {fill(t.verify.who, { days: settings.idRetentionDays })}
          </p>
          <IdUpload code={b.code} />
        </>
      )}
    </div>
  );
}
