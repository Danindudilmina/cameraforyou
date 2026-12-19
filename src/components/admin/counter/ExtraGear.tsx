"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useMessages } from "@/i18n/client";
import { fill, plural } from "@/i18n/fill";
import { formatRs } from "@/lib/format";
import { addPickupGear, pickupExtraOptions } from "@/app/admin/(app)/bookings/counter-actions";
import type { ExtraOption } from "@/lib/booking/pickup-changes";

/** "Add gear" at pickup: the customer wants another item. Shows what's free here for the whole booking. */
export function ExtraGear({ code, onError }: { code: string; onError: (msg: string | null) => void }) {
  const c = useMessages().admin.counter;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<{ days: number; options: ExtraOption[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const show = async () => {
    setOpen(true);
    setError(null);
    setList(null);
    try {
      setList((await pickupExtraOptions(code)) ?? { days: 0, options: [] });
    } catch {
      setError(c.offline);
    }
  };

  const add = async (o: ExtraOption) => {
    setBusy(o.productId);
    setError(null);
    try {
      const r = await addPickupGear(code, o.productId);
      if (!r.ok) return setError(r.error);
      setOpen(false);
      onError(null);
      router.refresh();
    } catch {
      setError(c.offline);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Button variant="secondary" className="self-start" onClick={() => void show()}>
        <Plus aria-hidden className="size-5" />
        {c.extraAdd}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={c.extraTitle}>
        <div className="flex flex-col gap-3">
          <p className="text-muted">{list ? fill(c.extraIntro, { days: plural(c.extraDays, list.days) }) : c.extraLoading}</p>
          {error && (
            <p role="alert" className="font-medium text-danger">
              {error}
            </p>
          )}
          {list && list.options.length === 0 && <p>{c.extraNone}</p>}
          {list?.options.map((o) => (
            <div key={o.productId} className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3 sm:flex-row sm:items-center">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{o.name}</span>
                <span className="text-sm text-muted tabular">
                  {fill(c.extraPrice, { rental: formatRs(o.line), deposit: formatRs(o.deposit) })} · {plural(c.extraFree, o.free)}
                </span>
              </span>
              <Button variant="secondary" loading={busy === o.productId} disabled={Boolean(busy)} onClick={() => void add(o)}>
                {c.extraAddThis}
              </Button>
            </div>
          ))}
        </div>
      </Sheet>
    </>
  );
}
