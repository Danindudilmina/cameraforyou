"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { WhatsAppIcon } from "@/components/layout/icons";
import { useMessages } from "@/i18n/client";
import { openWhatsApp } from "@/lib/client/wa-open";
import { waHoursOk, WA_BLOCK_TEXT, type WaBlock } from "@/lib/messages/wa-rules";
import { customerMessagedFirst, markWaOpened, markWaSent, skipWa, whatsappOff } from "@/app/admin/(app)/bookings/wa-actions";

export type WaRow = {
  id: string;
  label: string;
  status: "queued" | "opened" | "sent" | "failed";
  error: string | null;
  href: string | null;
  when: string;
  body: string;
  blocked?: WaBlock | null;
};

/** WhatsApp messages for this booking: open each in WhatsApp with one tap, then mark it sent. */
export function WaQueue({
  rows,
  customerId,
  code,
  optedIn,
  phone,
  waiting,
}: {
  rows: WaRow[];
  customerId: string;
  code: string;
  optedIn: boolean;
  phone?: string;
  waiting?: boolean;
}) {
  const t = useMessages().admin.waQueue;
  const router = useRouter();
  const [busy, start] = useTransition();
  const [stopSure, setStopSure] = useState(false);
  const act = (fn: () => Promise<void>) =>
    start(async () => {
      await fn();
      router.refresh();
    });
  const todo = rows.filter((r) => r.status === "queued" || r.status === "opened");
  const done = rows.filter((r) => r.status === "sent" || r.status === "failed");

  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <WhatsAppIcon className="size-5" />
        {t.title}
      </h2>
      {optedIn && waiting && phone && (
        <div className="flex flex-col gap-2 rounded-card border-l-4 border-warning bg-warning-tint p-3">
          <p className="text-sm font-medium text-warning">{t.blockNotYet}</p>
          <Button variant="secondary" className="self-start" loading={busy} onClick={() => act(() => customerMessagedFirst(phone, code))}>
            <Check aria-hidden className="size-5" />
            {t.messagedUs}
          </Button>
        </div>
      )}
      {!optedIn ? (
        <p className="text-muted">{t.notAgreed}</p>
      ) : todo.length === 0 ? (
        <p className="text-muted">{t.nothing}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {todo.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 border-b border-line pb-3 last:border-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{r.label}</span>
                {r.href && <StatusLabel tone={r.status === "opened" ? "info" : "neutral"}>{r.status === "opened" ? t.opened : t.toSend}</StatusLabel>}
              </div>
              <p className="rounded-card bg-off-white p-2 text-sm whitespace-pre-line break-words">{r.body}</p>
              {r.href && r.blocked ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-warning">{t[WA_BLOCK_TEXT[r.blocked]]}</span>
                  <Button variant="ghost" onClick={() => act(() => skipWa(r.id))}>
                    {t.skip}
                  </Button>
                </div>
              ) : r.href ? (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <a
                    href={r.href}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => {
                      // The page may have been open a while: check the hours again now.
                      if (!waHoursOk()) {
                        e.preventDefault();
                        router.refresh();
                        return;
                      }
                      openWhatsApp(e, r.href!);
                      act(() => markWaOpened(r.id));
                    }}
                    className="flex min-h-12 items-center justify-center gap-2 rounded-card border border-ink bg-surface px-4 font-semibold hover:bg-off-white"
                  >
                    <WhatsAppIcon className="size-5" />
                    {t.open}
                  </a>
                  <Button variant="secondary" loading={busy} onClick={() => act(() => markWaSent(r.id))}>
                    <Check aria-hidden className="size-5" />
                    {t.markSent}
                  </Button>
                  <Button variant="ghost" onClick={() => act(() => skipWa(r.id))}>
                    {t.skip}
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-muted">{t.stale}</span>
                  <Button variant="ghost" onClick={() => act(() => skipWa(r.id))}>
                    {t.skip}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-medium">{t.history}</summary>
          <ul className="flex flex-col gap-1">
            {done.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-1 text-sm">
                <span>{r.label}</span>
                <span className="flex items-center gap-1 text-muted tabular">
                  {r.status === "sent" && <CircleCheck aria-hidden className="size-4 text-success" />}
                  {r.when} · {r.status === "sent" ? t.sent : (r.error ?? t.notSent)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {optedIn &&
        (stopSure ? (
          <Button variant="danger" className="self-start" loading={busy} onClick={() => act(() => whatsappOff(customerId, code))}>
            {t.stopConfirm}
          </Button>
        ) : (
          <button type="button" onClick={() => setStopSure(true)} className="flex min-h-11 items-center self-start text-sm font-medium underline underline-offset-4">
            {t.stop}
          </button>
        ))}
    </section>
  );
}
