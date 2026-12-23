"use client";

import { useState } from "react";
import { ChevronDown, History, Printer } from "lucide-react";
import { Checkbox, RadioCard } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { fill, plural } from "@/i18n/fill";
import { cn } from "@/lib/cn";

type Unit = { id: string; shortCode: string; name: string; detail: string; place: string; demo: boolean; createdAt?: string };

const linkCls = "flex min-h-11 items-center justify-center gap-2 rounded-card px-4 font-semibold";

const smallLink = "min-h-11 shrink-0 rounded-card px-3 font-medium underline underline-offset-4";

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

  const addAll = (list: Unit[]) => setPicked((p) => new Set([...p, ...list.map((u) => u.id)]));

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
            <button type="button" className={smallLink} onClick={() => addAll(fresh)}>
              {t.selectAll}
            </button>
          )}
        </div>
        {fresh.length ? <Branches units={fresh} picked={picked} toggle={toggle} addAll={addAll} /> : <p className="text-muted">{t.noNew}</p>}
      </section>

      {recent.length > 0 && (
        <details className="group flex flex-col gap-2" open={!fresh.length}>
          <summary className="flex min-h-12 w-fit cursor-pointer list-none items-center gap-2 rounded-card border border-line bg-surface px-4 font-semibold hover:bg-hover [&::-webkit-details-marker]:hidden">
            <History aria-hidden className="size-5" />
            {fill(t.recent, { n: recent.length })}
            <ChevronDown aria-hidden className="size-5 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <div className="mt-2">
            <Branches units={recent} picked={picked} toggle={toggle} addAll={addAll} />
          </div>
        </details>
      )}

      {/* The one main action, always in view: the list above can be long. On phones it takes the place of the menu. */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-surface px-4 pt-2 pb-[max(8px,var(--safe-bottom))] md:sticky md:bottom-4 md:rounded-card md:border md:p-3">
        {ids.length > 0 && (
          <button type="button" className={smallLink} onClick={() => setPicked(new Set())}>
            {t.selectNone}
          </button>
        )}
        <a
          href={ids.length ? `/admin/labels/pdf?kind=sheet&size=${size}&units=${ids.join(",")}` : undefined}
          aria-disabled={!ids.length}
          target="_blank"
          rel="noreferrer"
          className={cn(linkCls, "min-h-13 flex-1", ids.length ? "bg-magenta text-white hover:bg-magenta-dark" : "pointer-events-none bg-line text-muted")}
        >
          <Printer aria-hidden className="size-5" />
          {ids.length ? plural(t.printSelected, ids.length) : t.noneChosen}
        </a>
      </div>
    </div>
  );
}

/** Units under their branch, each branch with its own "Select all". */
function Branches({ units, picked, toggle, addAll }: { units: Unit[]; picked: Set<string>; toggle: (id: string, on: boolean) => void; addAll: (list: Unit[]) => void }) {
  const t = useMessages().admin.labels;
  const places = [...new Set(units.map((u) => u.place))].sort();
  return (
    <div className="flex flex-col gap-4 md:grid md:grid-cols-[repeat(auto-fit,minmax(280px,1fr))] md:items-start">
      {places.map((place) => {
        const here = units.filter((u) => u.place === place);
        return (
          <section key={place} className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <h3 className="font-semibold [font-stretch:100%]">
                {place} <span className="font-normal text-muted">({here.length})</span>
              </h3>
              <button type="button" className={smallLink} aria-label={fill(t.selectAllAt, { place })} onClick={() => addAll(here)}>
                {t.selectAll}
              </button>
            </div>
            <UnitList units={here} picked={picked} toggle={toggle} />
          </section>
        );
      })}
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
