"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { CircleAlert } from "lucide-react";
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
export function ReviewSubmit({ code, rental, deposit, review, advance, part }: { code: string; rental: string; deposit: string; review: boolean; /** An advance is asked for: nothing to choose, `rental` is what is paid now. */ advance: boolean; /** Not empty when `rental` is only a share. */ part: string }) {
  const t = useMessages().checkout.review;
  const [pay, setPay] = useState<Pay | null>(advance ? "now" : null);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<{ text: string; field?: "pay" | "terms" } | null>(null);
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  // Go to what is missing: on a phone it is above or below the screen, and the button would seem to do nothing.
  useEffect(() => {
    if (!error?.field) return;
    const el = form.current?.querySelector<HTMLElement>(error.field === "pay" ? "fieldset" : '[data-field="terms"]');
    el?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [error]);

  const label = review ? t.sendRequest : pay === "pickup" ? t.bookPayLater : pay === "now" ? fill(t.payBank, { amount: rental }) : t.payChoose;

  return (
    <form
      ref={form}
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
          <legend className="mb-2 font-semibold">{advance ? t.advanceTitle : t.payTitle}</legend>
          {error?.field === "pay" && <Problem text={error.text} />}
          {advance && <p>{fill(t.advanceHelp, { amount: rental, part })}</p>}
          {!advance && (
          <>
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
          </>
          )}
          <p className="text-sm text-muted">{fill(t.atPickupNote, { deposit })}</p>
        </fieldset>
      )}
      <div data-field="terms" className="flex flex-col gap-1">
        {error?.field === "terms" && <Problem text={error.text} />}
        <Checkbox label={t.terms} checked={agreed} onChange={(e) => (setAgreed(e.target.checked), setError(null))} aria-invalid={error?.field === "terms" || undefined} />
      </div>
      {/* 8px past the screen edge: some phone previews draw a stray magenta line along the bottom edge of this bar. */}
      <div data-fixed-bar className="border-line bg-surface max-sm:fixed max-sm:inset-x-0 max-sm:-bottom-2 max-sm:z-30 max-sm:border-t max-sm:px-4 max-sm:pt-2 max-sm:pb-[calc(8px+max(8px,var(--safe-bottom)))] sm:bg-transparent">
        {error && !error.field && (
          <div className="pb-2">
            <Problem text={error.text} />
          </div>
        )}
        <Button type="submit" size="lg" loading={pending}>
          {label}
        </Button>
      </div>
    </form>
  );
}

function Problem({ text }: { text: string }) {
  return (
    <p role="alert" className="flex items-start gap-2 font-medium text-danger">
      <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
      {text}
    </p>
  );
}
