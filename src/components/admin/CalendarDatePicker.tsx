"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { afterDialogClosed } from "@/components/ui/useModalDialog";
import { Button } from "@/components/ui/Button";
import { DateRangeCalendar, type DateRange } from "@/components/booking/DateRangeCalendar";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { addDays, daysBetween, shortDayLabel, type DateKey } from "@/lib/dates";

/**
 * Admin calendar dates. "range": tap the first and last day (or a quick 1 / 2 / 4 weeks).
 * "day": tap one day (phone view). Opens as a bottom sheet on phones, a centred box on bigger screens.
 */
export function CalendarDatePicker({
  mode,
  base,
  query,
  today,
  from,
  span,
  day,
  maxSpan,
  label,
}: {
  mode: "range" | "day";
  base: string;
  /** The other settings to keep (branch, "only booked"), as a query string. */
  query: string;
  today: DateKey;
  from: DateKey;
  span: number;
  day: DateKey;
  maxSpan: number;
  /** What the button says ("20 Dec – 26 Dec"). */
  label: string;
}) {
  const t = useMessages().admin.calendar;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const startValue: DateRange = mode === "range" ? { start: from, end: addDays(from, span - 1) } : { start: day, end: day };
  const [value, setValue] = useState<DateRange>(startValue);
  const n = value.start && value.end ? daysBetween(value.start, value.end) + 1 : 0;
  const tooLong = n > maxSpan;

  function go(next: { from?: DateKey; span?: number; day?: DateKey }) {
    const s = new URLSearchParams(query);
    s.set("from", next.from ?? from);
    s.set("day", next.day ?? day);
    const sp = next.span ?? span;
    if (sp !== 7) s.set("span", String(sp));
    else s.delete("span");
    setOpen(false);
    afterDialogClosed(() => router.push(`${base}?${s}`));
  }

  function openSheet() {
    setValue(startValue);
    setOpen(true);
  }

  const chosen =
    value.start && value.end
      ? n === 1
        ? fill(t.oneDayChosen, { day: shortDayLabel(value.start) })
        : fill(t.daysChosen, {
            from: shortDayLabel(value.start),
            to: shortDayLabel(value.end),
            n,
          })
      : value.start
        ? t.tapLastDay
        : t.tapFirstDay;

  return (
    <>
      <button
        type="button"
        onClick={openSheet}
        aria-haspopup="dialog"
        className={cn("flex min-h-11 items-center gap-2 rounded-card border border-line bg-surface px-3 font-semibold tabular", mode === "day" && "w-full justify-center")}
      >
        <CalendarDays aria-hidden className="size-5 shrink-0" />
        <span>{label}</span>
        {mode === "range" && <span className="sr-only">, {t.chooseDates}</span>}
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={mode === "range" ? t.chooseDates : t.pickDay}
        height="tall"
        footer={
          mode === "range" ? (
            <div className="flex flex-col gap-2">
              <div role="group" aria-label={t.quickPick} className="flex flex-wrap gap-2">
                {[7, 14, 28].map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => go({ from: value.start ?? from, span: w })}
                    className="flex min-h-11 items-center rounded-card border border-line px-3 text-sm font-medium"
                  >
                    {w === 7 ? t.oneWeek : w === 14 ? t.twoWeeks : t.fourWeeks}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => go({ from: today, day: today, span: 7 })}
                  className="flex min-h-11 items-center rounded-card border border-line px-3 text-sm font-medium"
                >
                  {t.today}
                </button>
              </div>
              <p aria-live="polite" className={cn("text-sm", tooLong ? "font-medium text-danger" : "text-muted")}>
                {tooLong ? fill(t.maxDays, { n: maxSpan }) : chosen}
              </p>
              <Button size="lg" className="w-full" disabled={!value.start || !value.end || tooLong} onClick={() => value.start && go({ from: value.start, span: n })}>
                {t.showDates}
              </Button>
            </div>
          ) : null
        }
      >
        {open && (
          <DateRangeCalendar
            today={today}
            minDay={addDays(today, -180)}
            maxDay={addDays(today, 365)}
            value={value}
            words={{
              start: t.firstDay,
              end: t.lastDay,
              chooseStart: t.tapFirstDay,
              chooseEnd: t.tapLastDay,
            }}
            onChange={(v) => {
              if (mode === "day") {
                if (v.start) go({ day: v.start, from: v.start });
                return;
              }
              setValue(v);
            }}
          />
        )}
      </Sheet>
    </>
  );
}
