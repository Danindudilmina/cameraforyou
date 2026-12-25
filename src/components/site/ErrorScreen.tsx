"use client";

import { useEffect } from "react";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useMessages } from "@/i18n/client";
import { whatsappLink } from "@/config/business";

/** Shown when a page fails. The error is reported (without personal data) so the owner sees it. */
export function ErrorScreen({ error, retry, homeHref = "/" }: { error: unknown; retry: () => void; homeHref?: string }) {
  const t = useMessages().errorPage;
  useEffect(() => {
    const e = error as { message?: string; digest?: string } | null;
    fetch("/api/errors", {
      method: "POST",
      keepalive: true,
      body: JSON.stringify({ message: e?.message ?? String(error), digest: e?.digest, path: location.pathname }),
    }).catch(() => {});
  }, [error]);
  return (
    <div role="alert" className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-12">
      <h1 className="flex items-center gap-2 text-3xl font-bold">
        <CircleAlert aria-hidden className="size-7 shrink-0 text-danger" />
        {t.title}
      </h1>
      <p>{t.text}</p>
      <Button size="lg" onClick={() => retry()}>
        {t.retry}
      </Button>
      <a href={homeHref} className="flex min-h-11 items-center font-medium underline underline-offset-4">
        {t.home}
      </a>
      <a href={whatsappLink()} className="flex min-h-11 items-center font-medium underline underline-offset-4">
        {t.whatsapp}
      </a>
    </div>
  );
}
