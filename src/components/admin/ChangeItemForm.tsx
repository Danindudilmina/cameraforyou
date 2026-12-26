"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Search } from "lucide-react";
import type { ChoicesResult, ItemChoice } from "@/lib/booking/change-item";
import type { ChangeReason } from "@/lib/booking/change-price";
import { Button } from "@/components/ui/Button";
import { SelectField } from "@/components/ui/Field";
import { LensSpinner } from "@/components/ui/LensSpinner";
import { inputClass } from "@/components/ui/styles";
import { useOneOpen } from "@/components/admin/useOneOpen";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { compact, tokens } from "@/lib/catalogue/search";
import { formatRs } from "@/lib/format";

const FIRST = 6;

type Props = {
  code: string;
  name: string;
  load: () => Promise<ChoicesResult | null>;
  change: (productId: string, reason: string, expected: number) => Promise<{ ok: true; name: string; fee: number } | { ok: false; error: string }>;
};

/**
 * Other gear in place of one item, until pickup. The reason comes first, because it decides the price:
 * a problem on our side never costs the customer more.
 */
export function ChangeItemForm({ code, name, load, change }: Props) {
  const t = useMessages();
  const c = t.admin.changeItem;
  const n = t.admin.newBooking;
  const router = useRouter();
  const [open, setOpen, box] = useOneOpen();
  const [list, setList] = useState<Extract<ChoicesResult, { ok: true }> | null>(null);
  const [reason, setReason] = useState<ChangeReason | "">("");
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const message = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) message.current?.scrollIntoView({ block: "nearest" });
  }, [error]);

  const reload = async () => {
    const r = await load();
    if (r?.ok) setList(r);
    else setError(c.errors[r ? r.error : "failed"]);
  };
  const show = () => {
    setOpen(true);
    setList(null);
    setReason("");
    setQ("");
    setAll(false);
    setError(null);
    start(async () => {
      await reload().catch(() => setError(c.errors.failed));
    });
  };

  if (!open)
    return (
      <button type="button" aria-label={fill(c.title, { name })} onClick={show} className="flex min-h-11 items-center self-start text-sm font-medium underline underline-offset-4">
        {c.open}
      </button>
    );

  const asked = reason === "asked";
  const total = (g: ItemChoice) => (asked ? g.asked : g.ours);
  const pick = (g: ItemChoice) => {
    const fee = total(g);
    if (!reason || fee === null) return;
    setError(null);
    setPicked(g.id);
    start(async () => {
      try {
        const r = await change(g.id, reason, fee);
        if (r.ok) return router.replace(`/admin/bookings/${code}?done=itemchanged`);
        setError(r.error);
        router.refresh();
        await reload();
      } catch {
        setError(c.errors.failed);
      } finally {
        setPicked(null);
      }
    });
  };

  const words = tokens(q);
  const found = (list?.gear ?? []).filter((g) => words.every((w) => compact(`${g.name} ${g.words}`).includes(compact(w))));
  const shown = all || words.length ? found : found.slice(0, FIRST);
  const groups = [
    { title: c.sameType, gear: shown.filter((g) => g.sameType) },
    { title: c.others, gear: shown.filter((g) => !g.sameType) },
  ].filter((g) => g.gear.length);
  const ready = list && reason && !(asked && list.inKit);

  return (
    <div ref={box} className="flex w-full scroll-my-36 flex-col gap-3 rounded-card border border-ink p-3" aria-busy={busy}>
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold break-words">{fill(c.title, { name })}</h3>
        {list && <p className="text-sm text-muted tabular">{fill(c.now, { price: formatRs(list.now) })}</p>}
      </div>
      {error && (
        <p ref={message} role="alert" className="flex scroll-mt-36 items-start gap-2 font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {error}
        </p>
      )}
      {!list && !error && <LensSpinner size={32} label={t.common.loading} className="self-center text-magenta" />}
      {list && list.gear.length === 0 && <p className="text-muted">{c.none}</p>}
      {list && list.gear.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <SelectField label={c.why} value={reason} onChange={(e) => setReason(e.currentTarget.value as ChangeReason)}>
            <option value="" disabled>
              {t.admin.reasons.choose}
            </option>
            {(Object.keys(c.reasons) as ChangeReason[]).map((r) => (
              <option key={r} value={r}>
                {c.reasons[r]}
              </option>
            ))}
          </SelectField>
          {reason && <p className="text-sm text-muted">{list.inKit ? (asked ? c.kitAsked : c.kit) : asked ? c.asked : c.ours}</p>}
        </div>
      )}
      {ready && list.gear.length > 0 && (
        <>
          <label className="relative block">
            <span className="sr-only">{n.search}</span>
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
            <input type="search" enterKeyHint="search" autoComplete="off" value={q} onChange={(e) => setQ(e.currentTarget.value)} placeholder={n.search} className={cn(inputClass, "pl-11")} />
          </label>
          {found.length === 0 && <p className="text-muted">{fill(n.noneFound, { q })}</p>}
          {groups.map((group) => (
            <div key={group.title}>
              <h4 className="text-sm font-medium text-muted">{group.title}</h4>
              <ul className="divide-y divide-line">
                {group.gear.map((g) => (
                  <li key={g.id} className="flex items-center gap-3 py-2">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium break-words">{g.name}</span>
                      <span className="text-sm text-muted tabular">
                        {fill(total(g) === list.now ? c.same : c.total, { price: formatRs(total(g)!) })} <span className="whitespace-nowrap">· {fill(n.free, { n: g.free })}</span>
                      </span>
                    </span>
                    <Button variant="secondary" aria-label={fill(c.chooseItem, { name: g.name })} loading={picked === g.id} disabled={busy} onClick={() => pick(g)} className="shrink-0">
                      {c.choose}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {shown.length < found.length && (
            <Button variant="secondary" onClick={() => setAll(true)}>
              {fill(n.showAll, { n: found.length })}
            </Button>
          )}
        </>
      )}
      <Button variant="secondary" className="self-start" disabled={picked !== null} onClick={() => setOpen(false)}>
        {t.admin.counter.back}
      </Button>
    </div>
  );
}
