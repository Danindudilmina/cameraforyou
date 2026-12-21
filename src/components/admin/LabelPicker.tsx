"use client";

import { useState } from "react";
import { ChevronDown, History, Printer } from "lucide-react";
import { Checkbox, RadioCard } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { fill, plural } from "@/i18n/fill";
import { cn } from "@/lib/cn";

type Unit = { id: string; shortCode: string; name: string; detail: string; demo: boolean; createdAt?: string };

const linkCls = "flex min-h-11 items-center justify-center gap-2 rounded-card px-4 font-semibold";

/** New units are listed and ticked; older units wait behind the Recent button (owner, 22 Dec 2026). */
export function LabelPicker({ fresh, recent, preselect, perSheet }: { fresh: Unit[]; recent: Unit[]; preselect: boolean; perSheet: { standard: number; small: number } }) {
  const t = useMessages().admin.labels;
  const [size, setSize] = useState<"standard" | "small">("standard");
  const [picked, setPicked] = useState<Set<string>>(() => new Set(preselect ? fresh.map((u) => u.id) : []));
  const units = [...fresh, ...recent];
  if (!units.length) return <p className="text-muted">{t.none}</p>;
  const ids = units.filter((u) => picked.has(u.id)).map((u) => u.id);
  const testId = ids[0] ?? units[0].id;
  const toggle = (id: string, on: boolean) =>
    setPicked((p) => {
      const n = new Set(p);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
        <a href={`/admin/labels/pdf?kind=test&units=${testId}`} target="_blank" rel="noreferrer" className={cn(linkCls, "border border-ink self-start")}>
          <Printer aria-hidden className="size-5" />
          {t.testLabel}
        </a>
        <p className="text-sm text-muted">{t.testHint}</p>
      </section>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">{t.size}</legend>
        <RadioCard name="size" label={t.standard} checked={size === "standard"} onChange={() => setSize("standard")} />
        <RadioCard name="size" label={t.small} checked={size === "small"} onChange={() => setSize("small")} />
        <p className="text-sm text-muted">{fill(t.perSheet, { n: perSheet[size] })}</p>
      </fieldset>

      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">{t.newUnits}</h2>
          {fresh.length > 0 && (
            <div className="flex gap-2">
              <button type="button" className="min-h-11 rounded-card px-3 font-medium underline underline-offset-4" onClick={() => setPicked((p) => new Set([...p, ...fresh.map((u) => u.id)]))}>
                {t.selectAll}
              </button>
              <button type="button" className="min-h-11 rounded-card px-3 font-medium underline underline-offset-4" onClick={() => setPicked(new Set())}>
                {t.selectNone}
              </button>
            </div>
          )}
        </div>
        {fresh.length ? <UnitList units={fresh} picked={picked} toggle={toggle} /> : <p className="text-muted">{t.noNew}</p>}
      </section>

      {recent.length > 0 && (
        <details className="group flex flex-col gap-2" open={!fresh.length}>
          <summary className="flex min-h-12 w-fit cursor-pointer list-none items-center gap-2 rounded-card border border-line bg-surface px-4 font-semibold hover:bg-off-white [&::-webkit-details-marker]:hidden">
            <History aria-hidden className="size-5" />
            {fill(t.recent, { n: recent.length })}
            <ChevronDown aria-hidden className="size-5 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <div className="mt-2">
            <UnitList units={recent} picked={picked} toggle={toggle} />
          </div>
        </details>
      )}

      {/* The one main action. Not a bottom bar: the admin menu is already there. */}
      <div>
        <a
          href={ids.length ? `/admin/labels/pdf?kind=sheet&size=${size}&units=${ids.join(",")}` : undefined}
          aria-disabled={!ids.length}
          target="_blank"
          rel="noreferrer"
          className={cn(linkCls, "min-h-13 w-full", ids.length ? "bg-magenta text-white hover:bg-magenta-dark" : "pointer-events-none bg-line text-muted")}
        >
          <Printer aria-hidden className="size-5" />
          {plural(t.printSelected, ids.length)}
        </a>
      </div>
    </div>
  );
}

function UnitList({ units, picked, toggle }: { units: Unit[]; picked: Set<string>; toggle: (id: string, on: boolean) => void }) {
  return (
    <ul className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
      {units.map((u) => (
        <li key={u.id} className="px-3">
          <Checkbox
            checked={picked.has(u.id)}
            onChange={(e) => toggle(u.id, e.currentTarget.checked)}
            label={
              <span className="flex flex-col">
                <span>
                  <span className="font-semibold tabular">{u.shortCode}</span> {u.name}
                  {u.demo && <span className="text-muted"> · DEMO</span>}
                </span>
                {u.detail && <span className="text-sm text-muted">{u.detail}</span>}
              </span>
            }
          />
        </li>
      ))}
    </ul>
  );
}
