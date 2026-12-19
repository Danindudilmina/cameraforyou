"use client";

import { useId, useState } from "react";
import { CalendarDays, Check, Search } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { FieldShell } from "@/components/ui/Field";
import { inputClass } from "@/components/ui/styles";
import { DateRangeCalendar, type DateRange } from "@/components/booking/DateRangeCalendar";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { colomboDateKey } from "@/lib/format";
import { addDays, daysBetween, shortDayLabel, type DateKey } from "@/lib/dates";

/*
 * Our own date and time fields, used everywhere instead of the browser's date boxes.
 * Days are chosen on the same calendar customers use (bottom sheet on phones, centred box on bigger screens).
 * Times are a plain list in 30-minute steps (phones show their own wheel).
 * Values stay in the same shape as before: "2026-12-20" and "2026-12-20T09:00".
 */

const todayKey = () => colomboDateKey(new Date());
const fieldButton = cn(inputClass, "flex items-center gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60");

/** "9:00 am", "12:30 pm". */
export function timeLabel(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const ap = h < 12 ? "am" : "pm";
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${ap}`;
}

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

/** Time of day in 30-minute steps. A time already saved off the steps (e.g. 1:10 pm) stays in the list. */
export function TimeSelect({ label, value, onChange, disabled }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const id = useId();
  const list = value && !TIMES.includes(value) ? [...TIMES, value].sort() : TIMES;
  return (
    <FieldShell id={id} label={label}>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.currentTarget.value)}
        className={cn(inputClass, "appearance-none bg-[url(/icons/chevron-down.svg)] bg-[length:20px] bg-[right_12px_center] bg-no-repeat pr-10 tabular")}
      >
        {list.map((t) => (
          <option key={t} value={t}>
            {timeLabel(t)}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

type DayProps = {
  label: string;
  hint?: string;
  optional?: boolean;
  error?: string | null;
  /** "2026-12-20", or "" for none. */
  value: string;
  onChange: (v: string) => void;
  min?: DateKey;
  max?: DateKey;
  disabled?: boolean;
};

/** One day. Tap the field, tap a day. Optional fields can be cleared. */
export function DateField({ label, hint, optional, error, value, onChange, min, max, disabled }: DayProps) {
  const p = useMessages().pickers;
  const id = useId();
  const [open, setOpen] = useState(false);
  const today = todayKey();
  const lo = min ?? addDays(today, -365);
  const hi = max ?? addDays(today, 365);
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional}>
      <div className="flex gap-2">
        <button id={id} type="button" disabled={disabled} aria-haspopup="dialog" onClick={() => setOpen(true)} className={cn(fieldButton, "flex-1")}>
          <CalendarDays aria-hidden className="size-5 shrink-0 text-muted" />
          <span className={cn("tabular", !value && "text-muted")}>{value ? shortDayLabel(value) + " " + value.slice(0, 4) : p.notSet}</span>
        </button>
        {optional && value && !disabled && (
          <Button variant="secondary" onClick={() => onChange("")} className="shrink-0">
            {p.clear}
          </Button>
        )}
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title={label} height="tall">
        {open && (
          <DateRangeCalendar
            today={today}
            minDay={lo}
            maxDay={hi}
            value={value ? { start: value, end: value } : { start: null, end: null }}
            words={{ start: p.selected, end: p.selected, chooseStart: p.chooseDay, chooseEnd: p.chooseDay }}
            onChange={(v) => {
              if (!v.start) return;
              onChange(v.start);
              setOpen(false);
            }}
          />
        )}
      </Sheet>
    </FieldShell>
  );
}

/** A day and a time: "2026-12-20T09:00". */
export function DateTimeField({
  label,
  timeLabel: tLabel,
  value,
  onChange,
  min,
  max,
  disabled,
}: {
  label: string;
  timeLabel?: string;
  value: string;
  onChange: (v: string) => void;
  min?: DateKey;
  max?: DateKey;
  disabled?: boolean;
}) {
  const p = useMessages().pickers;
  const day = value.slice(0, 10);
  const time = value.slice(11, 16) || "09:00";
  return (
    <div className="grid grid-cols-[1fr_auto] items-end gap-2">
      <DateField label={label} value={day} onChange={(d) => onChange(`${d}T${time}`)} min={min} max={max} disabled={disabled} />
      <div className="w-36">
        <TimeSelect label={tLabel ?? p.time} value={time} disabled={disabled || !day} onChange={(t) => onChange(`${day}T${t}`)} />
      </div>
    </div>
  );
}

/** First and last day on one calendar, then a time for each: two values like "2026-12-20T09:00". */
export function DateTimeRangeField({
  label,
  from,
  to,
  onChange,
  min,
  max,
  fromTimeLabel,
  untilTimeLabel,
}: {
  label: string;
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  min?: DateKey;
  max?: DateKey;
  fromTimeLabel?: string;
  untilTimeLabel?: string;
}) {
  const p = useMessages().pickers;
  const id = useId();
  const today = todayKey();
  const [open, setOpen] = useState(false);
  const a = from.slice(0, 10);
  const b = to.slice(0, 10);
  const ta = from.slice(11, 16) || "09:00";
  const tb = to.slice(11, 16) || "19:00";
  const [draft, setDraft] = useState<DateRange>({ start: a || null, end: b || null });
  const n = draft.start && draft.end ? daysBetween(draft.start, draft.end) + 1 : 0;
  const shown = a && b ? (a === b ? shortDayLabel(a) : `${shortDayLabel(a)} – ${shortDayLabel(b)}`) : p.notSet;
  const summary =
    draft.start && draft.end
      ? n === 1
        ? fill(p.oneDay, { day: shortDayLabel(draft.start) })
        : fill(p.days, { from: shortDayLabel(draft.start), to: shortDayLabel(draft.end), n })
      : draft.start
        ? p.tapLast
        : p.tapFirst;
  return (
    <div className="flex flex-col gap-3">
      <FieldShell id={id} label={label}>
        <button
          id={id}
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            setDraft({ start: a || null, end: b || null });
            setOpen(true);
          }}
          className={fieldButton}
        >
          <CalendarDays aria-hidden className="size-5 shrink-0 text-muted" />
          <span className={cn("tabular", !(a && b) && "text-muted")}>{shown}</span>
        </button>
      </FieldShell>
      <div className="grid grid-cols-2 gap-2">
        <TimeSelect label={fromTimeLabel ?? p.fromTime} value={ta} onChange={(t) => onChange(`${a}T${t}`, to)} disabled={!a} />
        <TimeSelect label={untilTimeLabel ?? p.untilTime} value={tb} onChange={(t) => onChange(from, `${b}T${t}`)} disabled={!b} />
      </div>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        height="tall"
        footer={
          <div className="flex flex-col gap-2">
            <p aria-live="polite" className="text-sm text-muted">
              {summary}
            </p>
            <Button
              size="lg"
              className="w-full"
              disabled={!draft.start || !draft.end}
              onClick={() => {
                if (!draft.start || !draft.end) return;
                onChange(`${draft.start}T${ta}`, `${draft.end}T${tb}`);
                setOpen(false);
              }}
            >
              {p.useDates}
            </Button>
          </div>
        }
      >
        {open && (
          <DateRangeCalendar
            today={today}
            minDay={min ?? addDays(today, -365)}
            maxDay={max ?? addDays(today, 365)}
            value={draft}
            words={{ start: p.firstDay, end: p.lastDay, chooseStart: p.tapFirst, chooseEnd: p.tapLast }}
            onChange={setDraft}
          />
        )}
      </Sheet>
    </div>
  );
}

/** A list you can type into to narrow it down (e.g. units). Always shows the matches, one tap chooses. */
export function SearchList({ label, options, value, onChange }: { label: string; options: { id: string; label: string }[]; value: string; onChange: (id: string) => void }) {
  const p = useMessages().pickers;
  const id = useId();
  const [q, setQ] = useState("");
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = options.filter((o) => words.every((w) => o.label.toLowerCase().includes(w)));
  const chosen = options.find((o) => o.id === value);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      {chosen && (
        <p className="flex items-center gap-2 text-sm">
          <Check aria-hidden className="size-4 text-success" />
          <span className="font-semibold">{chosen.label}</span>
        </p>
      )}
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
        <input id={id} type="search" value={q} onChange={(e) => setQ(e.currentTarget.value)} placeholder={p.search} autoComplete="off" className={cn(inputClass, "pl-10")} />
      </div>
      <ul role="listbox" aria-label={label} className="max-h-60 overflow-y-auto overscroll-contain rounded-card border border-line">
        {shown.map((o) => {
          const on = o.id === value;
          return (
            <li key={o.id} role="option" aria-selected={on} className="border-b border-line last:border-b-0">
              <button
                type="button"
                onClick={() => onChange(o.id)}
                className={cn("flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left", on ? "bg-magenta-tint font-semibold" : "hover:bg-off-white")}
              >
                <span className="flex-1">{o.label}</span>
                {on && <Check aria-hidden className="size-5 shrink-0 text-magenta" />}
              </button>
            </li>
          );
        })}
        {!shown.length && <li className="px-3 py-3 text-muted">{p.noMatch}</li>}
      </ul>
    </div>
  );
}

