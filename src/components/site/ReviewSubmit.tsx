"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Checkbox, RadioCard } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { sendBooking } from "@/app/(site)/checkout/actions";

type Pay = "now" | "pickup";

/**
 * Review: the customer chooses to pay the rental now by bank transfer or when they collect
 * (owner decision, 19 Dec 2026), agrees to the terms and sends. Customers the owner approves
 * each time (`review`) send a request instead, with nothing to choose yet.
 */
export function ReviewSubmit({ code, rental, deposit, review }: { code: string; rental: string; deposit: string; review: boolean }) {
  const t = useMessages().checkout.review;
  const [pay, setPay] = useState<Pay | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<{ text: string; field?: "pay" | "terms" } | null>(null);
  const [pending, start] = useTransition();
  const label = review ? t.sendRequest : pay === "pickup" ? t.bookPayLater : pay === "now" ? fill(t.payBank, { amount: rental }) : t.payChoose;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!review && !pay) return setError({ text: t.payRequired, field: "pay" });
        if (!agreed) return setError({ text: t.termsRequired, field: "terms" });
        setError(null);
        start(async () => {
          const r = await sendBooking(code, agreed, pay ?? "now");
          if (r && !r.ok) setError({ text: r.error });
        });
      }}
    >
      {!review && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-semibold">{t.payTitle}</legend>
          <RadioCard
            name="pay"
            checked={pay === "now"}
            onChange={() => (setPay("now"), setError(null))}
            label={t.payNow}
            description={fill(t.payNowHelp, { amount: rental })}
          />
          <RadioCard
            name="pay"
            checked={pay === "pickup"}
            onChange={() => (setPay("pickup"), setError(null))}
            label={t.payLater}
            description={fill(t.payLaterHelp, { amount: rental })}
          />
          <p className="text-sm text-muted">{fill(t.atPickupNote, { deposit })}</p>
          {error?.field === "pay" && (
            <p role="alert" className="font-medium text-danger">
              {error.text}
            </p>
          )}
        </fieldset>
      )}
      <Checkbox label={t.terms} checked={agreed} onChange={(e) => (setAgreed(e.target.checked), setError(null))} />
      {error && error.field !== "pay" && (
        <p role="alert" className="font-medium text-danger">
          {error.text}
        </p>
      )}
      <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-surface px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <Button type="submit" size="lg" loading={pending}>
          {label}
        </Button>
      </div>
    </form>
  );
}
