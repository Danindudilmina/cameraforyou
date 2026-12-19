"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { WhatsAppIcon } from "@/components/layout/icons";
import { useMessages } from "@/i18n/client";
import { openWhatsApp } from "@/lib/client/wa-open";
import { waHoursOk, WA_BLOCK_TEXT, type WaBlock } from "@/lib/messages/wa-rules";
import { customerMessagedFirst, markWaOpened, markWaSent, skipWa } from "@/app/admin/(app)/bookings/wa-actions";

export type FreeAgainRow = { id: string; phone: string; body: string; href: string; opened: boolean; blocked?: WaBlock | null };

/** "Tell me when it's free" WhatsApp messages: open each with one tap, then mark it sent. */
export function FreeAgainQueue({ rows }: { rows: FreeAgainRow[] }) {
  const t = useMessages().admin.freeAgain;
  const q = useMessages().admin.waQueue;
  const router = useRouter();
  const [busy, start] = useTransition();
  const act = (fn: () => Promise<void>) =>
    start(async () => {
      await fn();
      router.refresh();
    });
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xl font-bold">
        {t.title} <span className="text-muted">({rows.length})</span>
      </h2>
      <p className="text-sm text-muted">{t.help}</p>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3">
            <span className="font-semibold tabular">{r.phone}</span>
            <p className="rounded-card bg-off-white p-2 text-sm break-words whitespace-pre-line">{r.body}</p>
            {r.blocked ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-warning">{q[WA_BLOCK_TEXT[r.blocked]]}</span>
                {r.blocked === "notYet" && (
                  <Button variant="secondary" loading={busy} onClick={() => act(() => customerMessagedFirst(r.phone))}>
                    <Check aria-hidden className="size-5" />
                    {q.messagedUs}
                  </Button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => act(() => skipWa(r.id))}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-card px-3 font-medium text-muted hover:bg-off-white"
                >
                  <X aria-hidden className="size-4" />
                  {t.skip}
                </button>
              </div>
            ) : (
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
                <Button variant="secondary" loading={busy} onClick={() => act(() => markWaSent(r.id))} className="sm:w-auto">
                  <Check aria-hidden className="size-5" />
                  {r.opened ? t.markSentOpened : t.markSent}
                </Button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => act(() => skipWa(r.id))}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-card px-3 font-medium text-muted hover:bg-off-white"
                >
                  <X aria-hidden className="size-4" />
                  {t.skip}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
