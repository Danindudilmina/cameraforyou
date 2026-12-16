"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { sendBooking } from "@/app/(site)/checkout/actions";

export function ReviewSubmit({ code, label }: { code: string; label: string }) {
  const t = useMessages().checkout.review;
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!agreed) return setError(t.termsRequired);
        setError(null);
        start(async () => {
          const r = await sendBooking(code, agreed);
          if (r && !r.ok) setError(r.error);
        });
      }}
    >
      <Checkbox label={t.terms} checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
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
