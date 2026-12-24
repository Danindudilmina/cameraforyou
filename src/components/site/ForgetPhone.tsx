"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useMessages } from "@/i18n/client";
import { forgetPhone } from "@/app/(site)/account/actions";
import { clearCart, useCart } from "./cart-store";
import { clearDetails, savedPhone, useHasDetails } from "./details-store";
import { clearSaved, useSaved } from "./saved-store";

/**
 * There is no login, so no logout: this clears everything personal from a shared device (owner, 24 Dec 2026).
 * Details, bookings list, saved gear and gear being chosen. Nothing is deleted or cancelled on our side.
 * Bookings and saved gear are only put aside: the same number entered here again brings them back.
 * Shown only when there is something to clear; asks once more before doing it.
 */
export function ForgetPhone({ hasBookings }: { hasBookings: boolean }) {
  const t = useMessages();
  const a = t.account;
  const router = useRouter();
  const details = useHasDetails();
  const saved = useSaved().length > 0;
  const cart = useCart().length > 0;
  const [sure, setSure] = useState(false);
  const [result, setResult] = useState<"done" | "failed" | null>(null);
  const [pending, start] = useTransition();

  const clear = () =>
    start(async () => {
      setResult(null);
      let tag: string | null;
      try {
        ({ tag } = await forgetPhone(savedPhone()));
      } catch {
        return setResult("failed");
      }
      clearDetails();
      clearSaved(tag);
      clearCart();
      setSure(false);
      setResult("done");
      router.refresh();
    });

  if (!hasBookings && !details && !saved && !cart && !pending) {
    return result === "done" ? (
      <p role="status" className="flex items-center gap-2 font-medium text-success">
        <CircleCheck aria-hidden className="size-5 shrink-0" />
        {a.forgotten}
      </p>
    ) : null;
  }
  return (
    <section className="flex flex-col gap-2 border-t border-line pt-4">
      <p className="text-sm text-muted">{sure ? a.forgetAsk : a.forgetHelp}</p>
      {result === "failed" && (
        <p role="alert" className="flex items-start gap-2 font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {a.forgetFailed}
        </p>
      )}
      {sure ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="danger" loading={pending} onClick={clear}>
            {a.forgetConfirm}
          </Button>
          <Button variant="secondary" disabled={pending} onClick={() => setSure(false)}>
            {a.details.cancel}
          </Button>
        </div>
      ) : (
        <Button variant="secondary" className="self-start" onClick={() => setSure(true)}>
          {a.forget}
        </Button>
      )}
    </section>
  );
}
