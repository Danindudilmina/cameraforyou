"use client";

import { MessageCircle } from "lucide-react";
import { logQuickWa } from "@/app/admin/(app)/bookings/wa-actions";

/** Quick WhatsApp messages from the booking page. Each tap is saved, so it counts towards the daily new-chat limit. */
export function WaQuickLinks({ code, choices }: { code: string; choices: { kind: string; label: string; href: string }[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {choices.map((w) => (
        <a
          key={w.kind}
          href={w.href}
          target="_blank"
          rel="noreferrer"
          onClick={() => void logQuickWa(code, w.kind, w.label)}
          className="flex min-h-11 items-center gap-2 rounded-card border border-line px-3 font-medium hover:bg-off-white"
        >
          <MessageCircle aria-hidden className="size-5" />
          {w.label}
        </a>
      ))}
    </div>
  );
}
