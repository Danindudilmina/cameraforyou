"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck, Plus, Search } from "lucide-react";
import type { AddableResult } from "@/lib/booking/pickup-changes";
import { Button } from "@/components/ui/Button";
import { LensSpinner } from "@/components/ui/LensSpinner";
import { inputClass } from "@/components/ui/styles";
import { useOneOpen } from "@/components/admin/useOneOpen";
import { useMessages } from "@/i18n/client";
import { fill, plural } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { compact, tokens } from "@/lib/catalogue/search";
import { formatRs } from "@/lib/format";

const FIRST = 6;

type Props = {
  load: () => Promise<AddableResult | null>;
  add: (productId: string) => Promise<{ ok: true; name: string; line: number } | { ok: false; error: string }>;
};

/** More gear on a booking that isn't collected yet: each Add goes on this booking at once, for the same dates. */
export function AddGearForm({ load, add }: Props) {
  const t = useMessages();
  const g = t.admin.addGear;
  const n = t.admin.newBooking;
  const router = useRouter();
  const [open, setOpen, box] = useOneOpen();
  const [list, setList] = useState<Extract<AddableResult, { ok: true }> | null>(null);
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  // Something went on the booking since the box was opened: only then is there anything to finish.
  const [any, setAny] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const message = useRef<HTMLDivElement>(null);
  // The list is long on a phone: bring the answer into view.
  useEffect(() => {
    if (added || error) message.current?.scrollIntoView({ block: "nearest" });
  }, [added, error]);

  const reload = async () => {
    const r = await load();
    if (r?.ok) setList(r);
    else setError(r ? g.errors[r.error] : g.errors.failed);
  };
  const show = () => {
    setOpen(true);
    setList(null);
    setQ("");
    setAll(false);
    setError(null);
    setAdded(null);
    setAny(false);
    start(async () => {
      await reload().catch(() => setError(g.errors.failed));
    });
  };
  const pick = (id: string) => {
    setError(null);
    setAdded(null);
    setAdding(id);
    start(async () => {
      try {
        const r = await add(id);
        if (r.ok) {
          setAdded(fill(g.added, { name: r.name, price: formatRs(r.line) }));
          setAny(true);
        } else setError(r.error);
        router.refresh();
        await reload();
      } catch {
        setError(g.errors.failed);
      } finally {
        setAdding(null);
      }
    });
  };

  if (!open)
    return (
      <Button variant="secondary" className="whitespace-nowrap max-sm:flex-1 max-sm:px-2" onClick={show}>
        <Plus aria-hidden className="size-5" />
        {t.admin.counter.extraAdd}
      </Button>
    );

  const words = tokens(q);
  const found = (list?.gear ?? []).filter((r) => words.every((w) => compact(`${r.name} ${r.words}`).includes(compact(w))));
  const shown = all || words.length ? found : found.slice(0, FIRST);
  return (
    <div ref={box} className="flex w-full scroll-my-36 flex-col gap-3 rounded-card border border-ink p-3" aria-busy={busy}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="font-semibold">{t.admin.counter.extraAdd}</h3>
        {list && <p className="text-sm text-muted">{plural(n.days, list.days)}</p>}
      </div>
      <div ref={message} className="scroll-mt-36 empty:hidden">
        {added && (
          <p role="status" className="flex items-start gap-2 font-medium text-success">
            <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
            {added}
          </p>
        )}
        {error && (
          <p role="alert" className="flex items-start gap-2 font-medium text-danger">
            <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
            {error}
          </p>
        )}
      </div>
      {!list && !error && <LensSpinner size={32} label={t.common.loading} className="self-center text-magenta" />}
      {list && (
        <>
          <p className="text-sm text-muted">{g.intro}</p>
          {list.gear.length === 0 ? (
            <p className="text-muted">{g.none}</p>
          ) : (
            <>
              <label className="relative block">
                <span className="sr-only">{n.search}</span>
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
                <input type="search" enterKeyHint="search" autoComplete="off" value={q} onChange={(e) => setQ(e.currentTarget.value)} placeholder={n.search} className={cn(inputClass, "pl-11")} />
              </label>
              {found.length === 0 && <p className="text-muted">{fill(n.noneFound, { q })}</p>}
              <ul className="divide-y divide-line">
                {shown.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 py-2">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium break-words">{r.name}</span>
                      <span className="text-sm text-muted tabular">
                        {formatRs(r.line)} · {fill(n.free, { n: r.free })}
                      </span>
                    </span>
                    <Button variant="secondary" aria-label={fill(n.addItem, { name: r.name })} loading={adding === r.id} disabled={busy} onClick={() => pick(r.id)} className="shrink-0">
                      {n.add}
                    </Button>
                  </li>
                ))}
              </ul>
              {shown.length < found.length && (
                <Button variant="secondary" onClick={() => setAll(true)}>
                  {fill(n.showAll, { n: found.length })}
                </Button>
              )}
            </>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {list && (
          <Button disabled={!any || adding !== null} onClick={() => setOpen(false)}>
            {t.admin.counter.addingDone}
          </Button>
        )}
        <Button variant="secondary" disabled={adding !== null} onClick={() => setOpen(false)}>
          {t.admin.counter.back}
        </Button>
      </div>
    </div>
  );
}

/** Takes gear added after booking off again, until it has been scanned. */
export function RemoveGearButton({ name, remove }: { name: string; remove: () => Promise<{ ok: true } | { ok: false; error: string }> }) {
  const t = useMessages().admin;
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={busy}
        aria-label={fill(t.newBooking.remove, { name })}
        onClick={() =>
          start(async () => {
            setError(null);
            try {
              const r = await remove();
              if (r.ok) router.refresh();
              else setError(r.error);
            } catch {
              setError(t.counter.extraFailed);
            }
          })
        }
        className="flex min-h-11 items-center self-start text-sm font-medium underline underline-offset-4 disabled:opacity-60"
      >
        {t.counter.extraRemove}
      </button>
      {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
    </>
  );
}
