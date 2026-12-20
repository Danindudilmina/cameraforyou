"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { displayPhone } from "@/lib/booking/rules";

/**
 * "They messaged us" with a check step (WhatsApp audit, 20 Dec 2026): one wrong tap would let the
 * shop start chats with this number, which is what Meta flags. Staff confirm that a message from
 * exactly this number arrived on the shop phone before it counts.
 */
export function MessagedUsButton({ phone, busy, onConfirm }: { phone: string; busy: boolean; onConfirm: () => void }) {
  const q = useMessages().admin.waQueue;
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <Button variant="secondary" className="self-start" loading={busy} onClick={() => setAsking(true)}>
        <Check aria-hidden className="size-5" />
        {q.messagedUs}
      </Button>
    );
  return (
    <div className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3">
      <p className="font-medium">{fill(q.messagedUsCheck, { phone: displayPhone(phone) })}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" loading={busy} onClick={onConfirm}>
          <Check aria-hidden className="size-5" />
          {q.messagedUsYes}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => setAsking(false)}>
          {q.messagedUsNo}
        </Button>
      </div>
    </div>
  );
}
