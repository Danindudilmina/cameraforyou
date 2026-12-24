"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Link2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { WhatsAppIcon } from "@/components/layout/icons";
import { useMessages } from "@/i18n/client";
import { saveToPhone } from "@/app/(site)/account/actions";

/** On a booking that is not over: the private link, to copy or send to their own WhatsApp chat. */
export function KeepLink({ url, phoneDigits }: { url: string; phoneDigits: string }) {
  const bt = useMessages().booking;
  const [copied, setCopied] = useState(false);
  const wa = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(`${bt.keep.waText}\n${url}`)}`;
  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <Link2 aria-hidden className="size-5" />
        {bt.keep.title}
      </h2>
      <p className="text-muted">{bt.keep.intro}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          variant="secondary"
          onClick={() => {
            void navigator.clipboard?.writeText(url).then(() => setCopied(true));
          }}
        >
          {copied ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}
          {copied ? bt.keep.copied : bt.keep.copy}
        </Button>
        <a href={wa} className="flex min-h-12 items-center justify-center gap-2 rounded-card border border-ink bg-surface px-4 font-semibold hover:bg-hover">
          <WhatsAppIcon className="size-5" />
          {bt.keep.whatsapp}
        </a>
      </div>
    </section>
  );
}

/** Opened from the private link on a new phone: save it there too, so the Booking tab lists it. */
export function SaveToPhone({ code, k }: { code: string; k: string }) {
  useEffect(() => {
    void saveToPhone(code, k);
  }, [code, k]);
  return null;
}
