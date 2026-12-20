"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { WA_PHONE_EVENT, waText } from "@/lib/client/wa-open";

/** On a computer, a WhatsApp button shows this: a QR code that opens the chat on the shop phone. */
export function WaPhoneSheet() {
  const t = useMessages().admin.wa;
  const [href, setHref] = useState<string | null>(null);
  const [svg, setSvg] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const on = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      setCopied(false);
      setSvg("");
      setHref(next);
      // QR codes stay black on white in dark mode (brand rule).
      void QRCode.toString(next, { type: "svg", margin: 2, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } }).then(setSvg);
    };
    window.addEventListener(WA_PHONE_EVENT, on);
    return () => window.removeEventListener(WA_PHONE_EVENT, on);
  }, []);

  const text = href ? waText(href) : "";
  return (
    <Sheet
      open={href !== null}
      onClose={() => setHref(null)}
      title={t.phoneTitle}
      footer={
        <Button size="lg" className="w-full" onClick={() => setHref(null)}>
          {t.phoneDone}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p>{t.phoneIntro}</p>
        <div className="mx-auto size-60 rounded-card border border-line bg-white p-2" aria-hidden dangerouslySetInnerHTML={{ __html: svg }} />
        {text && (
          <>
            <p className="rounded-card border border-line bg-off-white p-3 text-sm whitespace-pre-wrap">{text}</p>
            <Button
              variant="secondary"
              className="self-start"
              onClick={() => {
                void navigator.clipboard?.writeText(text).then(() => setCopied(true));
              }}
            >
              {copied ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}
              {copied ? t.phoneCopied : t.phoneCopy}
            </Button>
          </>
        )}
      </div>
    </Sheet>
  );
}
