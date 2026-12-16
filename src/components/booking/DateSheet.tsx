"use client";

import { useId, useState } from "react";
import { ArrowRight, CircleAlert } from "lucide-react";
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

export type BookingDates = { start: DateKey; end: DateKey; pickupMinutes: number; returnMinutes: number };

type Props = {
  open: boolean;
  onClose: () => void;
  onConfirm: (dates: BookingDates) => void;
  initial?: Partial<BookingDates>;
  today: DateKey;
  maxDay: DateKey;
  /** Opening hours in minutes from midnight (from Settings). */
  opensAt?: number;
  closesAt?: number;
  closedDays?: ReadonlySet<DateKey>;
  unavailableDays?: ReadonlySet<DateKey>;
  productName?: string;
  graceHours?: number;
  /** Extra check on the server rules (e.g. a pickup time that has already passed). Returns a message or null. */
  validate?: (dates: BookingDates) => string | null;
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
  opensAt = 9 * 60,
  closesAt = 19 * 60,
  closedDays,
  unavailableDays,
  productName,
  graceHours = 2,
  validate,
}: Props) {
  const t = useMessages();
  const tc = t.calendar;
  const pickupId = useId();
  const returnId = useId();
  const [range, setRange] = useState<DateRange>({ start: initial?.start ?? null, end: initial?.end ?? null });
  const [pickupMin, setPickupMin] = useState(initial?.pickupMinutes ?? opensAt);
  const [returnMin, setReturnMin] = useState(initial?.returnMinutes ?? opensAt);
  const [note, setNote] = useState<{ text: string; tone: "guide" | "problem" } | null>(null);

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
      const problem = validate?.({ start: range.start, end: range.end, pickupMinutes: pickupMin, returnMinutes: returnMin });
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
              <select id={pickupId} className={cn(inputClass, "min-h-11")} value={pickupMin} onChange={(e) => setPickupMin(Number(e.target.value))}>
                {times.map((m) => (
                  <option key={m} value={m}>
                    {timeLabel(m)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={returnId} className="text-sm font-medium">
                {tc.returnTime}
              </label>
              <select id={returnId} className={cn(inputClass, "min-h-11")} value={returnMin} onChange={(e) => setReturnMin(Number(e.target.value))}>
                {times.map((m) => (
                  <option key={m} value={m}>
                    {timeLabel(m)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Button
            size="lg"
            aria-disabled={!ready || undefined}
            onClick={() => {
              if (!ready || !range.start || !range.end) return;
              onConfirm({ start: range.start, end: range.end, pickupMinutes: pickupMin, returnMinutes: returnMin });
            }}
          >
            {tc.useDates}
            {days !== null && <span className="font-normal"> · {plural(t.common.days, days)}</span>}
          </Button>
        </div>
      }
    >
      <div className="-mt-4 mb-2 flex items-center gap-2 border-b border-line py-3 text-sm" aria-hidden>
        <span className={cn("rounded-card px-2 py-1", !range.start && "bg-magenta-tint font-semibold")}>
          {tc.pickup} <strong className="tabular">{range.start ? shortDayLabel(range.start) : "–"}</strong>
        </span>
        <ArrowRight className="size-4 text-muted" />
        <span className={cn("rounded-card px-2 py-1", range.start && !range.end && "bg-magenta-tint font-semibold")}>
          {tc.return} <strong className="tabular">{range.end ? shortDayLabel(range.end) : "–"}</strong>
        </span>
      </div>
      <DateRangeCalendar
        today={today}
        maxDay={maxDay}
        value={range}
        onChange={(v) => {
          setRange(v);
        }}
        closedDays={closedDays}
        unavailableDays={unavailableDays}
        productName={productName}
        onMessage={(text, tone) => setNote({ text, tone })}
      />
    </Sheet>
  );
}
