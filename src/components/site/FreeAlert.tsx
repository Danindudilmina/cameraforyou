"use client";

import { WhatsAppIcon } from "@/components/layout/icons";
import { useState, useTransition } from "react";
import { Bell, CircleCheck } from "lucide-react";
import { whatsappLink } from "@/config/business";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { Checkbox, TextField } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { createFreeAlert } from "@/app/(site)/gear/alert-actions";

/** "Tell me when it's free": a WhatsApp number or an email, for the chosen dates and place. */
export function FreeAlert({ productId, item, from, to, place }: { productId: string; item: string; from: string; to: string; place: string }) {
  const t = useMessages().alerts;
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState(false);
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (done) {
    return (
      <div className="flex flex-col gap-2">
        <p role="status" className="flex items-start gap-2 font-medium text-success">
          <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
          {done}
        </p>
        {whatsapp && phone && (
          <>
            <p className="text-sm text-muted">{t.waStart}</p>
            <a href={whatsappLink(fill(t.waStartMessage, { item }))} className="flex min-h-11 items-center gap-2 self-start font-medium underline underline-offset-4">
              <WhatsAppIcon className="size-5" />
              {t.waStartButton}
            </a>
          </>
        )}
      </div>
    );
  }

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Bell aria-hidden className="size-5" />
        {t.button}
      </Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t.title}
        footer={
          <Button size="lg" type="submit" form="free-alert" loading={pending} loadingLabel={t.submit}>
            {t.submit}
          </Button>
        }
      >
        <form
          id="free-alert"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            start(async () => {
              const r = await createFreeAlert(productId, { phone, email, whatsapp });
              if (!r.ok) return setError({ text: r.error, field: r.field });
              setOpen(false);
              setDone(r.message);
            });
          }}
        >
          <p>{fill(t.intro, { item, from, to, place })}</p>
          <TextField
            label={t.phone}
            hint={t.phoneHint}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            optional
            value={phone}
            onChange={(e) => setPhone(e.currentTarget.value)}
            error={error?.field === "phone" ? error.text : null}
          />
          {phone.trim() && (
            <div className="flex flex-col gap-1">
              <Checkbox label={t.consent} checked={whatsapp} onChange={(e) => setWhatsapp(e.currentTarget.checked)} />
              {error?.field === "consent" && (
                <p role="alert" className="font-medium text-danger">
                  {error.text}
                </p>
              )}
            </div>
          )}
          <TextField
            label={t.email}
            hint={t.emailHint}
            type="email"
            inputMode="email"
            autoComplete="email"
            optional
            value={email}
            onChange={(e) => setEmail(e.currentTarget.value)}
            error={error?.field === "email" ? error.text : null}
          />
          {error && !error.field && (
            <p role="alert" className="font-medium text-danger">
              {error.text}
            </p>
          )}
        </form>
      </Sheet>
    </>
  );
}
