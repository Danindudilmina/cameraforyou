"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { cancelStarted } from "@/app/(site)/checkout/actions";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { afterDialogClosed } from "@/components/ui/useModalDialog";
import { useMessages } from "@/i18n/client";
import { clearCart } from "./cart-store";

/**
 * Stops a booking that is not sent yet (owner, 26 Dec 2026): the selected gear goes and anything held for it is free at
 * once. Dates stay, bookings already placed are not touched. On the Booking page, Details and Review.
 */
export function CancelStarted({ others = false, button = false }: { /** This device has placed bookings too: say they stay. */ others?: boolean; /** A button beside another one, not a link. */ button?: boolean }) {
  const t = useMessages().cart.stop;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const stop = () =>
    start(async () => {
      setFailed(false);
      const ok = await cancelStarted().then((r) => r.ok, () => false);
      if (!ok) return setFailed(true);
      clearCart();
      setOpen(false);
      // Replaces Review, so back never returns to a booking that is gone.
      afterDialogClosed(() => {
        router.replace("/cart");
        router.refresh();
      });
    });
  const ask = () => (setFailed(false), setOpen(true));
  return (
    <>
      {button ? (
        <Button variant="danger" className="max-sm:px-2" onClick={ask}>
          {t.openShort}
        </Button>
      ) : (
        <button type="button" onClick={ask} className="flex min-h-11 items-center self-center font-medium text-danger underline underline-offset-4 sm:self-start">
          {t.open}
        </button>
      )}
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t.title}
        footer={
          <div className="flex flex-col gap-2">
            <Button variant="danger" size="lg" loading={pending} onClick={stop}>
              {t.confirm}
            </Button>
            <Button variant="secondary" size="lg" disabled={pending} onClick={() => setOpen(false)}>
              {t.keep}
            </Button>
          </div>
        }
      >
        <p className="text-lg">{t.body}</p>
        {others && <p className="mt-2 text-muted">{t.others}</p>}
        {failed && (
          <p role="alert" className="mt-2 flex items-start gap-2 font-medium text-danger">
            <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
            {t.failed}
          </p>
        )}
      </Sheet>
    </>
  );
}
