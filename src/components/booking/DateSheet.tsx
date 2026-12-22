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

export type BookingDates = {
  start: DateKey;
  end: DateKey;
  pickupMinutes: number;
  returnMinutes: number;
};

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
  hoursFor?: (placeSlug?: string) => {
    opensAt: number;
    closesAt: number;
    closedDays: ReadonlySet<DateKey>;
  };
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

/** "Pickup / Wed 30 Dec" above a time dropdown. Shows "Tap a day" on the day the customer chooses next. */
function DayLabel({
  htmlFor,
  srText,
  word,
  day,
  active,
  tapDay,
}: {
  htmlFor: string;
  srText: string;
  word: string;
  day: DateKey | null;
  active: boolean;
  tapDay: string;
}) {
  return (
    <label htmlFor={htmlFor} className="flex flex-col">
      <span className="sr-only">{srText}, </span>
      <span aria-hidden className="text-xs font-medium text-muted">
        {word}
      </span>
      <span
        className={cn(
          "text-base tabular",
          day
            ? "font-bold"
            : active
              ? "font-semibold text-magenta"
              : "text-muted",
        )}
      >
        {day ? shortDayLabel(day) : active ? tapDay : "–"}
      </span>
    </label>
  );
}

/**
 * Almost full-screen sheet: calendar scrolls; the chosen days, times, day count and the main button
 * stay fixed at the bottom. Nothing else sits above the calendar except the place, so on a phone
 * (Safari's bars take a third of the screen) at least three weeks show.
 */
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
  const [range, setRange] = useState<DateRange>({
    start: initial?.start ?? null,
    end: initial?.end ?? null,
  });
  const [placeSlug, setPlaceSlug] = useState(initialPlace ?? places[0]?.slug);
  const branch = hoursFor?.(placeSlug);
  const opensAt = branch?.opensAt ?? shopOpens;
  const closesAt = branch?.closesAt ?? shopCloses;
  const closedDays = branch?.closedDays ?? shopClosed;
  const startTime = defaultTime({ opensAt, closesAt });
  const [pickupMin, setPickupMin] = useState(
    initial?.pickupMinutes ?? startTime,
  );
  const [returnMin, setReturnMin] = useState(
    initial?.returnMinutes ?? startTime,
  );
  const [note, setNote] = useState<{
    text: string;
    tone: "guide" | "problem";
  } | null>(null);
  // Busy days belong to the place the sheet was opened for; another place has its own gear.
  const busy = placeSlug === initialPlace ? unavailableDays : undefined;

  const times: number[] = [];
  for (let m = opensAt; m <= closesAt; m += 30) times.push(m);

  let days: number | null = null;
  let timeProblem: string | null = null;
  if (range.start && range.end) {
    const p = colomboDateTime(
      range.start,
      Math.floor(pickupMin / 60),
      pickupMin % 60,
    );
    const r = colomboDateTime(
      range.end,
      Math.floor(returnMin / 60),
      returnMin % 60,
    );
    if (r <= p) timeProblem = tc.returnBeforePickup;
    else {
      days = chargedDays(p, r, graceHours);
      const problem = validate?.(
        {
          start: range.start,
          end: range.end,
          pickupMinutes: pickupMin,
          returnMinutes: returnMin,
        },
        placeSlug,
      );
      if (problem) {
        timeProblem = problem;
        days = null;
      }
    }
  }
  const ready = days !== null;
  const problem = timeProblem ?? (note?.tone === "problem" ? note.text : null);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={tc.title}
      height="tall"
      footer={
        <div className="flex flex-col gap-3">
          {/* Problems only: the labels below already show the chosen days, or "Tap a day". */}
          {problem && (
            <p
              className="flex items-start gap-1.5 text-sm font-medium text-danger"
              aria-hidden
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0" />
              {problem}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <DayLabel
                htmlFor={pickupId}
                srText={tc.pickupTime}
                word={tc.pickup}
                day={range.start}
                active={!range.start}
                tapDay={tc.tapDay}
              />
              <Select
                id={pickupId}
                className={cn(inputClass, "min-h-11")}
                value={pickupMin}
                onChange={(e) => setPickupMin(Number(e.target.value))}
              >
                {times.map((m) => (
                  <option key={m} value={m}>
                    {timeLabel(m)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <DayLabel
                htmlFor={returnId}
                srText={tc.returnTime}
                word={tc.return}
                day={range.end}
                active={!!range.start && !range.end}
                tapDay={tc.tapDay}
              />
              <Select
                id={returnId}
                className={cn(inputClass, "min-h-11")}
                value={returnMin}
                onChange={(e) => setReturnMin(Number(e.target.value))}
              >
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
              onConfirm(
                {
                  start: range.start,
                  end: range.end,
                  pickupMinutes: pickupMin,
                  returnMinutes: returnMin,
                },
                placeSlug,
              );
            }}
          >
            {tc.useDates}
            {days !== null && (
              <span className="font-normal">
                {" "}
                · {plural(t.common.days, days)}
              </span>
            )}
          </Button>
        </div>
      }
    >
      {places.length > 1 && (
        <fieldset className="mb-3 flex flex-col gap-2">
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
                  "flex min-h-11 flex-auto cursor-pointer items-center justify-center rounded-card border px-3 text-center text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-magenta",
                  placeSlug === pl.slug
                    ? "border-2 border-magenta bg-magenta-tint text-ink"
                    : "border-line bg-surface text-ink hover:bg-off-white",
                )}
              >
                <input
                  type="radio"
                  name="cfy-place"
                  value={pl.slug}
                  checked={placeSlug === pl.slug}
                  onChange={() => setPlaceSlug(pl.slug)}
                  className="sr-only"
                />
                {pl.name}
              </label>
            ))}
          </div>
          <p className="text-sm text-muted">{tc.placeHint}</p>
        </fieldset>
      )}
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
