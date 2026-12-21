"use client";

import { useId, useState } from "react";
import { CircleAlert, MapPin } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/Field";
import { DateRangeCalendar, type DateRange } from "./DateRangeCalendar";
import { useMessages } from "@/i18n/client";
import { plural } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { shortDayLabel, type DateKey } from "@/lib/dates";
import { colomboDateTime } from "@/lib/format";
import { chargedDays } from "@/lib/rental-days";
import { defaultTime } from "@/lib/catalogue/dates";
import { Select } from "@/components/ui/Select";

export type BookingDates = { start: DateKey; end: DateKey; pickupMinutes: number; returnMinutes: number };

type Props = {
  open: boolean;
  onClose: () => void;
  /** placeSlug is the chosen pickup place (each place has its own gear). */
  onConfirm: (dates: BookingDates, placeSlug?: string) => void;
  places?: { slug: string; name: string }[];
  initialPlace?: string;
  initial?: Partial<BookingDates>;
  today: DateKey;
  maxDay: DateKey;
  /** Opening hours in minutes from midnight (from Settings). */
  opensAt?: number;
  closesAt?: number;
  closedDays?: ReadonlySet<DateKey>;
  /** Per-branch hours: when given, the times and closed days follow the branch chosen in the sheet. */
  hoursFor?: (placeSlug?: string) => { opensAt: number; closesAt: number; closedDays: ReadonlySet<DateKey> };
  unavailableDays?: ReadonlySet<DateKey>;
  productName?: string;
  graceHours?: number;
  /** Extra check on the server rules (e.g. a pickup time that has already passed). Returns a message or null. */
  validate?: (dates: BookingDates, placeSlug?: string) => string | null;
};

function timeLabel(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** Almost full-screen sheet: calendar scrolls; times, day count and the main button stay fixed at the bottom. */
export default function DateSheet({
  open,
  onClose,
  onConfirm,
  initial,
  today,
  maxDay,
  opensAt: shopOpens = 9 * 60,
  closesAt: shopCloses = 19 * 60,
  closedDays: shopClosed,
  hoursFor,
  unavailableDays,
  productName,
  graceHours = 2,
  validate,
  places = [],
  initialPlace,
}: Props) {
  const t = useMessages();
  const tc = t.calendar;
  const pickupId = useId();
  const returnId = useId();
  const [range, setRange] = useState<DateRange>({ start: initial?.start ?? null, end: initial?.end ?? null });
  const [placeSlug, setPlaceSlug] = useState(initialPlace ?? places[0]?.slug);
  const branch = hoursFor?.(placeSlug);
  const opensAt = branch?.opensAt ?? shopOpens;
  const closesAt = branch?.closesAt ?? shopCloses;
  const closedDays = branch?.closedDays ?? shopClosed;
  const startTime = defaultTime({ opensAt, closesAt });
  const [pickupMin, setPickupMin] = useState(initial?.pickupMinutes ?? startTime);
  const [returnMin, setReturnMin] = useState(initial?.returnMinutes ?? startTime);
  const [note, setNote] = useState<{ text: string; tone: "guide" | "problem" } | null>(null);
  // Busy days belong to the place the sheet was opened for; another place has its own gear.
  const busy = placeSlug === initialPlace ? unavailableDays : undefined;

  const times: number[] = [];
  for (let m = opensAt; m <= closesAt; m += 30) times.push(m);

  let days: number | null = null;
  let timeProblem: string | null = null;
  if (range.start && range.end) {
    const p = colomboDateTime(range.start, Math.floor(pickupMin / 60), pickupMin % 60);
    const r = colomboDateTime(range.end, Math.floor(returnMin / 60), returnMin % 60);
    if (r <= p) timeProblem = tc.returnBeforePickup;
    else {
      days = chargedDays(p, r, graceHours);
      const problem = validate?.({ start: range.start, end: range.end, pickupMinutes: pickupMin, returnMinutes: returnMin }, placeSlug);
      if (problem) {
        timeProblem = problem;
        days = null;
      }
    }
  }
  const ready = days !== null;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={tc.title}
      height="tall"
      footer={
        <div className="flex flex-col gap-3">
          {(timeProblem || note) && (
            <p
              className={cn(
                "flex items-start gap-1.5 text-sm",
                timeProblem || note?.tone === "problem" ? "font-medium text-danger" : "text-muted",
              )}
              aria-hidden
            >
              {(timeProblem || note?.tone === "problem") && <CircleAlert className="mt-0.5 size-4 shrink-0" />}
              {timeProblem ?? note?.text}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor={pickupId} className="text-sm font-medium">
                {tc.pickupTime}
              </label>
              <Select id={pickupId} className={cn(inputClass, "min-h-11")} value={pickupMin} onChange={(e) => setPickupMin(Number(e.target.value))}>
                {times.map((m) => (
                  <option key={m} value={m}>
                    {timeLabel(m)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={returnId} className="text-sm font-medium">
                {tc.returnTime}
              </label>
              <Select id={returnId} className={cn(inputClass, "min-h-11")} value={returnMin} onChange={(e) => setReturnMin(Number(e.target.value))}>
                {times.map((m) => (
                  <option key={m} value={m}>
                    {timeLabel(m)}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <Button
            size="lg"
            aria-disabled={!ready || undefined}
            onClick={() => {
              if (!ready || !range.start || !range.end) return;
              onConfirm({ start: range.start, end: range.end, pickupMinutes: pickupMin, returnMinutes: returnMin }, placeSlug);
            }}
          >
            {tc.useDates}
            {days !== null && <span className="font-normal"> · {plural(t.common.days, days)}</span>}
          </Button>
        </div>
      }
    >
      {places.length > 1 && (
        <fieldset className="mb-4 flex flex-col gap-2">
          <legend className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <MapPin aria-hidden className="size-4" />
            {tc.place}
          </legend>
          {/* Widths follow the names, so a long one (Bambalapitiya) is not squeezed at 360px. */}
          <div className="flex flex-wrap gap-2">
            {places.map((pl) => (
              <label
                key={pl.slug}
                className={cn(
                  "flex min-h-12 flex-auto cursor-pointer items-center justify-center rounded-card border px-3 text-center text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-magenta",
                  placeSlug === pl.slug ? "border-2 border-magenta bg-magenta-tint text-ink" : "border-line bg-surface text-ink hover:bg-off-white",
                )}
              >
                <input type="radio" name="cfy-place" value={pl.slug} checked={placeSlug === pl.slug} onChange={() => setPlaceSlug(pl.slug)} className="sr-only" />
                {pl.name}
              </label>
            ))}
          </div>
          <p className="text-sm text-muted">{tc.placeHint}</p>
        </fieldset>
      )}
      <div className="mb-2 grid grid-cols-2 gap-2" aria-hidden>
        {(
          [
            [tc.pickup, range.start, pickupMin, !range.start],
            [tc.return, range.end, returnMin, !!range.start && !range.end],
          ] as const
        ).map(([label, day, mins, active]) => (
          <div key={label} className={cn("flex flex-col rounded-card border px-3 py-2", active ? "border-2 border-magenta" : "border-line")}>
            <span className="text-xs font-medium text-muted">{label}</span>
            <span className="text-lg font-bold tabular">{day ? shortDayLabel(day) : "–"}</span>
            <span className="text-sm text-muted tabular">{day ? timeLabel(mins) : active ? tc.tapDay : "\u00a0"}</span>
          </div>
        ))}
      </div>
      <DateRangeCalendar
        today={today}
        maxDay={maxDay}
        value={range}
        onChange={(v) => {
          setRange(v);
        }}
        closedDays={closedDays}
        unavailableDays={busy}
        productName={productName}
        onMessage={(text, tone) => setNote({ text, tone })}
      />
    </Sheet>
  );
}
