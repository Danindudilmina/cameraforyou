"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/styles";
import { useMessages } from "@/i18n/client";
import { applyCoupon, removeCoupon } from "@/app/(site)/cart/actions";

/** Coupon field in the booking summary. One code per booking. */
export function CouponBox({ applied, problem, note = null }: { applied: string | null; problem: string | null; note?: string | null }) {
  const t = useMessages().cart;
  const router = useRouter();
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (applied || problem || note) {
    return (
      <div className="flex flex-col gap-2">
        {note && (
          <p role="status" className="flex items-start gap-2 text-sm font-medium">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-info" />
            {note}
          </p>
        )}
        {note && !applied ? null : applied ? (
          <p className="flex items-start gap-2 text-sm font-medium text-success">
            <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
            {applied}
          </p>
        ) : (
          <p role="alert" className="flex items-start gap-2 text-sm font-medium text-danger">
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {problem}
          </p>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await removeCoupon();
              router.refresh();
            })
          }
          className="flex min-h-11 items-center gap-2 self-start rounded-card font-medium underline underline-offset-4"
        >
          <X aria-hidden className="size-4" />
          {t.couponRemove}
        </button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await applyCoupon(code);
          if (!r.ok) return setError(r.error ?? null);
          router.refresh();
        });
      }}
    >
      <label htmlFor={id} className="font-medium">
        {t.couponLabel}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          className={`${inputClass} min-w-0 flex-1 uppercase`}
          value={code}
          onChange={(e) => setCode(e.currentTarget.value)}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={30}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
        />
        <Button type="submit" variant="secondary" loading={pending} loadingLabel={t.couponApply} disabled={!code.trim()} className="w-auto shrink-0 px-5">
          {t.couponApply}
        </Button>
      </div>
      {error && (
        <p id={`${id}-err`} className="flex items-start gap-1.5 text-sm font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
    </form>
  );
}
