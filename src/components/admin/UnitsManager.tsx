"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Plus, QrCode } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, inputClass } from "@/components/ui/Field";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { useMessages } from "@/i18n/client";
import { formatRs } from "@/lib/format";
import { cn } from "@/lib/cn";
import { archiveUnit, saveUnit } from "@/app/admin/(app)/gear/actions";

const CONDITIONS = ["excellent", "good", "fair", "needs_repair", "retired"] as const;
type Condition = (typeof CONDITIONS)[number];

export type AdminUnit = {
  id: string;
  serialNumber: string;
  label: string;
  locationId: string;
  condition: Condition;
  purchaseDate: string;
  purchaseCost: string;
  notes: string;
  active: boolean;
  isDemo: boolean;
};

type Props = { productId: string; units: AdminUnit[]; locations: { id: string; name: string }[] };

export function UnitsManager({ productId, units, locations }: Props) {
  const t = useMessages().admin.gear.unitsSection;
  const [adding, setAdding] = useState(false);
  const blank: AdminUnit = { id: "", serialNumber: "", label: "", locationId: locations[0]?.id ?? "", condition: "good", purchaseDate: "", purchaseCost: "", notes: "", active: true, isDemo: false };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">{t.intro}</p>
      {units.length === 0 && !adding && <StatusLabel tone="danger">{t.none}</StatusLabel>}
      <ul className="flex flex-col gap-2">
        {units.map((u) => (
          <li key={u.id}>
            <details className="rounded-card border border-line">
              <summary className="flex min-h-12 cursor-pointer flex-wrap items-center gap-2 px-3 py-2">
                <span className="font-semibold">{u.label || u.serialNumber}</span>
                <span className="text-sm text-muted">{u.serialNumber}</span>
                <StatusLabel tone={u.active && u.condition !== "retired" ? "success" : "neutral"}>
                  {u.active && u.condition !== "retired" ? t.conditions[u.condition] : t.inactive}
                </StatusLabel>
                {u.isDemo && <StatusLabel tone="info">DEMO</StatusLabel>}
                {u.purchaseCost && <span className="text-sm text-muted tabular">{formatRs(Number(u.purchaseCost))}</span>}
              </summary>
              <div className="flex flex-col gap-3 border-t border-line p-3">
                <div className="flex flex-wrap gap-2">
                  <Link href={`/admin/units/${u.id}`} className="flex min-h-11 items-center gap-2 rounded-card border border-line px-3 font-medium hover:bg-off-white">
                    {t.history}
                  </Link>
                  <a href={`/admin/units/${u.id}/label`} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-2 rounded-card border border-line px-3 font-medium hover:bg-off-white">
                    <QrCode aria-hidden className="size-5" />
                    {t.qrLabel}
                  </a>
                </div>
                <UnitForm productId={productId} unit={u} locations={locations} />
              </div>
            </details>
          </li>
        ))}
      </ul>
      {adding ? (
        <div className="rounded-card border border-ink p-3">
          <UnitForm productId={productId} unit={blank} locations={locations} onDone={() => setAdding(false)} />
        </div>
      ) : (
        <Button variant="secondary" className="self-start" onClick={() => setAdding(true)}>
          <Plus aria-hidden className="size-5" />
          {t.add}
        </Button>
      )}
    </div>
  );
}

function UnitForm({ productId, unit, locations, onDone }: { productId: string; unit: AdminUnit; locations: { id: string; name: string }[]; onDone?: () => void }) {
  const t = useMessages().admin.gear.unitsSection;
  const router = useRouter();
  const ids = useId();
  const [u, setU] = useState(unit);
  const [error, setError] = useState<{ field?: string; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof AdminUnit>(k: K, v: AdminUnit[K]) => setU((x) => ({ ...x, [k]: v }));

  const input = (k: "serialNumber" | "label" | "purchaseDate" | "purchaseCost", label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}, help?: string) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${ids}-${k}`} className="font-medium">
        {label}
      </label>
      {help && <p className="text-sm text-muted">{help}</p>}
      <input
        id={`${ids}-${k}`}
        className={inputClass}
        value={u[k]}
        aria-invalid={error?.field === k || undefined}
        onChange={(e) => set(k, k === "purchaseCost" ? e.target.value.replace(/[^\d]/g, "") : e.target.value)}
        {...extra}
      />
      {error?.field === k && <p className="text-sm font-medium text-danger">{error.text}</p>}
    </div>
  );

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await saveUnit({
            id: u.id || undefined,
            productId,
            serialNumber: u.serialNumber,
            label: u.label,
            locationId: u.locationId,
            condition: u.condition,
            purchaseDate: u.purchaseDate,
            purchaseCost: u.purchaseCost,
            notes: u.notes,
            active: u.active,
          });
          if (!r.ok) {
            setError({ field: r.field, text: r.error });
            return;
          }
          router.refresh();
          onDone?.();
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {input("serialNumber", t.serial, { autoCapitalize: "characters", required: true })}
        {input("label", t.label, {}, t.labelHelp)}
        <div className="flex flex-col gap-1">
          <label htmlFor={`${ids}-loc`} className="font-medium">
            {t.location}
          </label>
          <select id={`${ids}-loc`} className={inputClass} value={u.locationId} onChange={(e) => set("locationId", e.target.value)}>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${ids}-cond`} className="font-medium">
            {t.condition}
          </label>
          <select id={`${ids}-cond`} className={inputClass} value={u.condition} onChange={(e) => set("condition", e.target.value as Condition)}>
            {CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {t.conditions[c]}
              </option>
            ))}
          </select>
        </div>
        {input("purchaseDate", t.purchaseDate, { type: "date" })}
        {input("purchaseCost", t.purchaseCost, { inputMode: "numeric" })}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${ids}-notes`} className="font-medium">
          {t.notes}
        </label>
        <textarea id={`${ids}-notes`} rows={2} className={cn(inputClass, "py-2")} value={u.notes} onChange={(e) => set("notes", e.target.value)} />
      </div>
      <Checkbox label={t.active} checked={u.active} onChange={(e) => set("active", e.target.checked)} />
      {error && !error.field && <p className="font-medium text-danger">{error.text}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="secondary" loading={pending}>
          {t.saveUnit}
        </Button>
        {u.id && (
          <Button
            variant="danger"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await archiveUnit(u.id);
                if (!r.ok) setError({ text: r.error });
                router.refresh();
              })
            }
          >
            {t.archive}
          </Button>
        )}
      </div>
    </form>
  );
}
