"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { useMessages } from "@/i18n/client";
import { cancelBooking } from "@/app/(site)/booking/actions";

/** Shows the exact refund before the customer confirms. */
export function CancelBooking({ code, k, refundText }: { code: string; k: string | null; refundText: string }) {
  const messages = useMessages();
  const t = messages.booking;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-11 items-center self-center font-medium text-danger sm:self-start underline underline-offset-4">
        {t.cancel}
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t.cancelTitle}
        footer={
          <div className="flex flex-col gap-2">
            <Button
              variant="danger"
              size="lg"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const r = await cancelBooking(code, k);
                  if (!r.ok) return setError(true);
                  setOpen(false);
                  router.refresh();
                })
              }
            >
              {t.cancelConfirm}
            </Button>
            <Button variant="secondary" size="lg" onClick={() => setOpen(false)}>
              {t.cancelKeep}
            </Button>
          </div>
        }
      >
        <p className="text-lg">{refundText}</p>
        {error && <p className="mt-2 font-medium text-danger">{messages.checkout.notice.generic}</p>}
      </Sheet>
    </>
  );
}
