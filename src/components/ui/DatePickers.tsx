"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { CalendarDays, Check, Search, X } from "lucide-react";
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

const noSubscribe = () => () => {};
/**
 * Today in Colombo, read in the browser only: Next.js must not bake "now" into a page prepared ahead.
 * While the page is being prepared, a stand-in day is used; it only sets the calendar's range.
 */
function useTodayKey(fallback?: string): string {
  return useSyncExternalStore(noSubscribe, () => colomboDateKey(new Date()), () => fallback || "2026-01-01");
}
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
  const today = useTodayKey(value || min);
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
  const today = useTodayKey(from.slice(0, 10));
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

/**
 * The usual search box with a dropdown (combobox): shows the chosen item; tap or type to open the
 * matches, arrow keys and Enter work, Escape closes, the clear button empties it.
 */
export function SearchList({ label, options, value, onChange }: { label: string; options: { id: string; label: string }[]; value: string; onChange: (id: string) => void }) {
  const p = useMessages().pickers;
  const id = useId();
  const chosen = options.find((o) => o.id === value);
  const [q, setQ] = useState<string | null>(null); // null = not typing: the box shows the chosen item
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const words = (q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const shown = options.filter((o) => words.every((w) => o.label.toLowerCase().includes(w)));
  const pick = (o: { id: string }) => {
    onChange(o.id);
    setQ(null);
    setOpen(false);
  };
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.max(0, Math.min(shown.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Enter" && open && shown[active]) {
      e.preventDefault();
      pick(shown[active]);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation(); // close the dropdown, not the sheet
      setOpen(false);
      setQ(null);
    }
  };
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && shown[active] ? `${id}-${shown[active].id}` : undefined}
          value={q ?? chosen?.label ?? ""}
          onChange={(e) => {
            setQ(e.currentTarget.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={(e) => {
            e.currentTarget.select();
            setOpen(true);
          }}
          onClick={() => setOpen(true)}
          onBlur={() => {
            setOpen(false);
            setQ(null);
          }}
          onKeyDown={onKey}
          placeholder={p.search}
          autoComplete="off"
          className={cn(inputClass, "pr-11 pl-10", chosen && q === null && "font-semibold")}
        />
        {(value || q) && (
          <button
            type="button"
            aria-label={p.clear}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange("");
              setQ("");
              setOpen(true);
            }}
            className="absolute top-1/2 right-1 flex size-11 -translate-y-1/2 items-center justify-center rounded-card text-muted hover:text-ink"
          >
            <X aria-hidden className="size-5" />
          </button>
        )}
        {open && (
          <ul
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto overscroll-contain rounded-card border border-line bg-surface shadow-lg"
          >
            {shown.map((o, i) => {
              const on = o.id === value;
              return (
                <li
                  key={o.id}
                  id={`${id}-${o.id}`}
                  role="option"
                  aria-selected={on}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(o)}
                  onMouseEnter={() => setActive(i)}
                  className={cn("flex min-h-11 cursor-pointer items-center gap-2 px-3 py-2", i === active && "bg-off-white", on && "font-semibold")}
                >
                  <span className="flex-1">{o.label}</span>
                  {on && <Check aria-hidden className="size-5 shrink-0 text-magenta" />}
                </li>
              );
            })}
            {!shown.length && <li className="px-3 py-3 text-muted">{p.noMatch}</li>}
          </ul>
        )}
      </div>
    </div>
  );
}

