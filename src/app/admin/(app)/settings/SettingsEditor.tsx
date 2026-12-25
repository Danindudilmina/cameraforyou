"use client";

import { useId, useState, useTransition } from "react";
import { Check, CircleAlert, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, SelectField, inputClass } from "@/components/ui/Field";
import { DateField, TimeSelect } from "@/components/ui/DatePickers";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { useMessages } from "@/i18n/client";
import { formatRs } from "@/lib/format";
import { DEFAULT_LATE_STEPS, lateStepPrice, type LateStep } from "@/lib/booking/counter";
import { FoldBox } from "@/components/ui/FoldBox";
import { Switch } from "@/components/ui/Switch";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { LATE_DAY_CHOICES, groupOrder, settingLayout, type Editor, type FieldDef, type SettingKey } from "@/lib/settings/definitions";
import type { Features } from "@/lib/features-shared";
import { saveSetting } from "./actions";

export type SettingRow = { key: SettingKey; value: unknown; confirmed: boolean; updated_at: string };

type Json = Record<string, unknown>;

type PlaceName = { slug: string; name: string };

export function SettingsEditor({ rows, places = [], canEdit, on, features, launch }: { rows: SettingRow[]; places?: PlaceName[]; canEdit: boolean; on: Pick<Features, "deposits" | "advance" | "late_fee" | "cancellation_fee">; features: React.ReactNode; launch: React.ReactNode }) {
  const t = useMessages().admin.settings;
  const byKey = new Map(rows.map((r) => [r.key, r]));
  // Rules of something switched off are not asked (unless they still have to be confirmed before launch).
  const off: Partial<Record<SettingKey, boolean>> = { deposit_methods: !on.deposits, advance: !on.advance, late_return: !on.late_fee, cancellation_by_customer: !on.cancellation_fee };
  const shown = settingLayout.filter((s) => byKey.has(s.key) && (!off[s.key] || !byKey.get(s.key)!.confirmed));
  const groups = groupOrder.map((g) => ({ g, items: shown.filter((s) => s.group === g) })).filter((x) => x.items.length);
  /** A folded section opens first, then the page goes to it. */
  const jump = (id: string) => (e: React.MouseEvent) => {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    // A mouse can't swipe: slide the row so the clicked button is in the middle and the next ones show.
    const btn = e.currentTarget as HTMLElement;
    const row = btn.parentElement!;
    row.scrollTo({ left: btn.offsetLeft - (row.clientWidth - btn.offsetWidth) / 2 });
    if (el instanceof HTMLDetailsElement) el.open = true;
    el.scrollIntoView({ block: "start" });
    (el.querySelector("summary") ?? el).focus?.({ preventScroll: true });
  };
  const links = [
    ...(launch ? [{ id: "g-launch", label: t.launch }] : []),
    ...groups.map(({ g }) => ({ id: `g-${g}`, label: t.groups[g] })),
    { id: "g-features", label: t.features.title },
  ];
  return (
    <div className="flex flex-col gap-4">
      {/* Long page: jump straight to a section. One row that slides sideways and stays on screen while scrolling (owner, 24 Dec: several rows took too much space). */}
      <nav aria-label={t.jumpTo} className="sticky top-[calc(108px+env(safe-area-inset-top))] z-10 -mx-4 flex gap-2 overflow-x-auto border-b border-line bg-off-white px-4 py-2 no-scrollbar sm:-mx-6 sm:px-6">
        {links.map((l) => (
          <a key={l.id} href={`#${l.id}`} onClick={jump(l.id)} className="flex min-h-11 shrink-0 items-center rounded-card border border-line bg-surface px-3 text-sm font-medium whitespace-nowrap hover:border-ink">
            {l.label}
          </a>
        ))}
      </nav>
      {launch}
      {groups.map(({ g, items }) => {
        const ok = items.filter((s) => byKey.get(s.key)!.confirmed).length;
        return (
          <FoldBox
            key={g}
            id={`g-${g}`}
            className="scroll-mt-44"
            title={<h2 className="text-xl font-bold">{t.groups[g]}</h2>}
            note={`${items.map((s) => t.items[s.key].label).join(", ")} · ${ok === items.length ? t.allConfirmed : fill(t.someConfirmed, { n: ok, total: items.length })}`}
          >
            <div className="flex flex-col gap-4">
              {items.map((s) => (
                <SettingCard key={s.key} row={byKey.get(s.key)!} editor={s.editor} places={places} canEdit={canEdit} />
              ))}
            </div>
          </FoldBox>
        );
      })}
      {features}
    </div>
  );
}

function SettingCard({ row, editor, places, canEdit }: { row: SettingRow; editor: Editor; places: PlaceName[]; canEdit: boolean }) {
  const t = useMessages().admin.settings;
  const item = t.items[row.key];
  const [value, setValue] = useState<unknown>(row.value);
  const [confirmed, setConfirmed] = useState(row.confirmed);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  const headingId = useId();
  // What was last saved: compared against this, not the page's first load, so a save clears "Not saved yet".
  const [base, setBase] = useState({ value: row.value, confirmed: row.confirmed });
  const dirty = JSON.stringify(value) !== JSON.stringify(base.value) || confirmed !== base.confirmed;

  return (
    <form
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setResult(null);
        start(async () => {
          const r = await saveSetting(row.key, value, confirmed);
          if (r.ok) setBase({ value, confirmed });
          setResult(r.ok ? { ok: true, message: t.saved } : { ok: false, message: r.error });
        });
      }}
    >
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 id={headingId} className="font-semibold">
            {item.label}
          </h3>
          <StatusLabel tone={base.confirmed ? "success" : "neutral"}>{base.confirmed ? t.confirmed : t.notConfirmed}</StatusLabel>
        </div>
        <p className="text-sm text-muted">{item.help}</p>
      </div>

      <fieldset disabled={!canEdit || pending} className="flex flex-col gap-3">
        <legend className="sr-only">{item.label}</legend>
        <ValueEditor
          editor={editor}
          value={value}
          places={places}
          onChange={(v) => {
            setValue(v);
            setResult(null);
          }}
        />
      </fieldset>

      {canEdit && (
        <>
          <Checkbox
            label={t.confirmBox}
            checked={confirmed}
            onChange={(e) => {
              setConfirmed(e.currentTarget.checked);
              setResult(null);
            }}
            disabled={pending}
          />
          <div className="flex flex-wrap items-center gap-3">
            {dirty && (
              <>
                <span className="text-sm font-medium">{t.unsaved}</span>
                <Button type="submit" loading={pending} loadingLabel={t.save}>
                  {t.save} {item.label.toLowerCase()}
                </Button>
              </>
            )}
            {result && (
              <p role={result.ok ? "status" : "alert"} className={cn("flex items-start gap-1.5 text-sm font-medium", result.ok ? "text-success" : "text-danger")}>
                {!result.ok && <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />}
                {result.message}
              </p>
            )}
          </div>
        </>
      )}
    </form>
  );
}

function toInt(raw: string): number | string {
  return /^\d+$/.test(raw) ? Number(raw) : raw;
}

function ValueEditor({ editor, value, places = [], onChange }: { editor: Editor; value: unknown; places?: PlaceName[]; onChange: (v: unknown) => void }) {
  const t = useMessages().admin.settings;
  const id = useId();

  switch (editor.kind) {
    case "number":
      return <NumberInput id={id} label="" unit={t.units[editor.unit]} value={value} onChange={onChange} hideLabel />;

    case "boolean":
      return (
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span className="font-medium">{value ? t.features.on : t.features.off}</span>
          <Switch on={Boolean(value)} onChange={onChange} />
        </label>
      );

    case "fixed":
      return null;

    case "lateFee":
      return <LateStepsEditor value={(value ?? {}) as Json} onChange={onChange} />;

    case "object": {
      const obj = (value ?? {}) as Json;
      return (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
            {editor.fields.map((f) => (
              <FieldInput key={f.path} field={f} value={obj[f.path]} onChange={(v) => onChange({ ...obj, [f.path]: v })} />
            ))}
          </div>
          {editor.weekdays && (
            <WeekdayPicker days={(obj[editor.weekdays] as number[]) ?? []} onChange={(days) => onChange({ ...obj, [editor.weekdays!]: days })} />
          )}
        </div>
      );
    }

    case "rows": {
      const rows = (Array.isArray(value) ? value : []) as Json[];
      return (
        <div className="flex flex-col gap-3">
          {rows.map((r, i) => (
            <div key={i} className="flex flex-col gap-2 rounded-card border border-line p-3">
              <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
                {editor.fields.map((f) => (
                  <FieldInput key={f.path} field={f} value={r[f.path]} onChange={(v) => onChange(rows.map((x, j) => (j === i ? { ...x, [f.path]: v } : x)))} />
                ))}
              </div>
              <Button variant="danger" className="self-start" onClick={() => onChange(rows.filter((_, j) => j !== i))}>
                <Trash2 aria-hidden className="size-4" /> {t.remove}
              </Button>
            </div>
          ))}
          <Button variant="secondary" className="self-start whitespace-nowrap" onClick={() => onChange([...rows, editor.newRow])}>
            <Plus aria-hidden className="size-4" /> {t.add}
          </Button>
        </div>
      );
    }

    case "branchHours": {
      const all = (value ?? {}) as Record<string, { all_day: boolean; days: number[]; open: string; close: string }>;
      return (
        <div className="flex flex-col gap-4">
          {places.map((p) => {
            const h = all[p.slug];
            if (!h) return null;
            const set = (next: Partial<typeof h>) => onChange({ ...all, [p.slug]: { ...h, ...next } });
            return (
              <fieldset key={p.slug} className="flex flex-col gap-3 rounded-card border border-line p-3">
                <legend className="px-1 font-semibold">{p.name}</legend>
                <WeekdayPicker days={h.days} onChange={(days) => set({ days })} />
                <Checkbox label={t.allDay} checked={h.all_day} onChange={(e) => set({ all_day: e.currentTarget.checked })} />
                {!h.all_day && (
                  <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
                    <FieldInput field={{ kind: "time", path: "open", label: "open" }} value={h.open} onChange={(v) => set({ open: String(v) })} />
                    <FieldInput field={{ kind: "time", path: "close", label: "close" }} value={h.close} onChange={(v) => set({ close: String(v) })} />
                  </div>
                )}
                {h.days.length === 0 && <p className="text-sm text-muted">{t.branchHidden}</p>}
              </fieldset>
            );
          })}
        </div>
      );
    }

    case "dates": {
      const dates = (Array.isArray(value) ? value : []) as string[];
      return <DatesEditor dates={dates} onChange={onChange} />;
    }

    case "choices": {
      const chosen = (Array.isArray(value) ? value : []) as string[];
      return (
        <div className="flex flex-col">
          {editor.options.map((o) => (
            <Checkbox
              key={o}
              label={t.methods[o as keyof typeof t.methods] ?? o}
              checked={chosen.includes(o)}
              onChange={() => onChange(chosen.includes(o) ? chosen.filter((x) => x !== o) : [...chosen, o])}
            />
          ))}
        </div>
      );
    }
  }
}

function WeekdayPicker({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  const t = useMessages().admin.settings;
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{t.fields.days}</legend>
      <div className="flex flex-wrap gap-2">
        {t.weekdays.map((d, i) => {
          const day = i + 1;
          const on = days.includes(day);
          return (
            <label
              key={d}
              className={cn(
                "flex min-h-11 min-w-16 cursor-pointer flex-col items-center justify-center rounded-card border px-2 py-1 leading-tight font-semibold has-focus-visible:outline-2 has-focus-visible:outline-magenta",
                on ? "border-ink bg-ink text-surface" : "border-line bg-surface text-muted",
              )}
            >
              <input type="checkbox" className="sr-only" checked={on} onChange={() => onChange(on ? days.filter((x) => x !== day) : [...days, day].sort())} />
              <span>{d}</span>
              <span className="flex items-center gap-0.5 text-xs font-normal">
                {on ? <Check aria-hidden className="size-3" /> : null}
                {on ? t.open : t.closed}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function FieldInput({ field, value, onChange }: { field: FieldDef; value: unknown; onChange: (v: unknown) => void }) {
  const t = useMessages().admin.settings;
  const id = useId();
  const label = t.fields[field.label as keyof typeof t.fields];
  if (field.kind === "number") return <NumberInput id={id} label={label} unit={field.unit ? t.units[field.unit] : undefined} value={value} onChange={onChange} />;
  if (field.kind === "time") return <TimeSelect label={label} value={String(value ?? "").slice(0, 5)} onChange={onChange} />;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        type="text"
        inputMode={field.kind === "text" ? field.inputMode : undefined}
        className={inputClass}
        value={String(value ?? "")}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
    </div>
  );
}

function NumberInput({
  id,
  label,
  unit,
  value,
  onChange,
  hideLabel,
}: {
  id: string;
  label: string;
  unit?: string;
  value: unknown;
  onChange: (v: unknown) => void;
  hideLabel?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {!hideLabel && (
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
      )}
      <div className="flex items-center gap-2">
        {unit === "Rs" && <span className="text-muted">{unit}</span>}
        <input
          id={id}
          aria-label={hideLabel ? unit : undefined}
          inputMode="numeric"
          pattern="[0-9]*"
          className={cn(inputClass, "w-28 tabular")}
          value={String(value ?? "")}
          onChange={(e) => onChange(toInt(e.currentTarget.value.trim()))}
        />
        {unit && unit !== "Rs" && <span className="text-muted">{unit}</span>}
      </div>
    </div>
  );
}

/** The late price list: up to so many hours late, a fixed amount or a number of days' price. */
function LateStepsEditor({ value, onChange }: { value: Json; onChange: (v: unknown) => void }) {
  const t = useMessages().admin.settings;
  const w = t.late;
  const steps = (value.steps ?? DEFAULT_LATE_STEPS) as (Omit<LateStep, "up_to_hours" | "amount"> & { up_to_hours: unknown; amount: unknown })[];
  const save = (next: typeof steps) => onChange({ ...value, steps: next });
  const set = (i: number, part: Partial<(typeof steps)[number]>) => save(steps.map((s, j) => (j === i ? { ...s, ...part } : s)));
  const last = steps.reduce((n, s) => Math.max(n, Number(s.up_to_hours) || 0), 0);
  return (
    <div className="flex flex-col gap-3">
      {steps.map((s, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-card border border-line p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <LateNumber label={w.upTo} unit={t.units.hours} value={s.up_to_hours} onChange={(v) => set(i, { up_to_hours: v })} />
            <SelectField
              label={w.price}
              value={s.by === "rupees" ? "rupees" : String(s.amount)}
              onChange={(e) => {
                const v = e.currentTarget.value;
                set(i, v === "rupees" ? { by: "rupees", amount: "" } : { by: "days", amount: Number(v) });
              }}
            >
              <option value="rupees">{w.fixed}</option>
              {LATE_DAY_CHOICES.map((d) => (
                <option key={d} value={d}>
                  {d === 0.5 ? w.half : d === 1 ? w.oneDay : fill(w.days, { n: d })}
                </option>
              ))}
            </SelectField>
            {s.by === "rupees" && <LateNumber label={w.amount} unit={t.units.rupees} value={s.amount} onChange={(v) => set(i, { amount: v })} />}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted tabular">
              {typeof s.amount === "number" && s.by === "days" ? fill(w.example, { day: formatRs(EXAMPLE_DAY), fee: formatRs(lateStepPrice(s as LateStep, EXAMPLE_DAY)) }) : w.wholeBooking}
            </p>
            {steps.length > 1 && (
              <Button variant="danger" onClick={() => save(steps.filter((_, j) => j !== i))}>
                <Trash2 aria-hidden className="size-4" /> {t.remove}
              </Button>
            )}
          </div>
        </div>
      ))}
      <Button variant="secondary" className="self-start whitespace-nowrap" onClick={() => save([...steps, { up_to_hours: last + 12, by: "days", amount: 4 }])}>
        <Plus aria-hidden className="size-4" /> {t.add}
      </Button>
      {last > 0 && <p className="text-sm text-muted">{fill(w.beyond, { hours: last })}</p>}
    </div>
  );
}

const EXAMPLE_DAY = 8000;

function LateNumber(p: { label: string; unit: string; value: unknown; onChange: (v: unknown) => void }) {
  const id = useId();
  return <NumberInput id={id} {...p} />;
}

function DatesEditor({ dates, onChange }: { dates: string[]; onChange: (v: unknown) => void }) {
  const t = useMessages().admin.settings;
  const [draft, setDraft] = useState("");
  return (
    <div className="flex flex-col gap-3">
      {dates.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {dates.map((d) => (
            <li key={d} className="flex items-center gap-1 rounded-card border border-line pl-3 tabular">
              {d}
              <button
                type="button"
                className="flex size-11 items-center justify-center text-danger"
                aria-label={`${t.remove} ${d}`}
                onClick={() => onChange(dates.filter((x) => x !== d))}
              >
                <Trash2 aria-hidden className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-end gap-2">
        <div className="flex flex-1 flex-col gap-1.5">
          <DateField label={t.fields.date} value={draft} onChange={setDraft} />
        </div>
        <Button
          variant="secondary"
          className="shrink-0 whitespace-nowrap"
          disabled={!draft || dates.includes(draft)}
          onClick={() => {
            onChange([...dates, draft].sort());
            setDraft("");
          }}
        >
          <Plus aria-hidden className="size-4" /> {t.add}
        </Button>
      </div>
    </div>
  );
}
