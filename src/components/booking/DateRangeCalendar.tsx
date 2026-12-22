"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import {
  addDays,
  addMonths,
  compareKeys,
  firstOfMonth,
  longDayLabel,
  monthGrid,
  monthLabel,
  shortDayLabel,
  weekdayMonFirst,
  type DateKey,
} from "@/lib/dates";

export type DateRange = { start: DateKey | null; end: DateKey | null };

type Props = {
  today: DateKey;
  /** Furthest bookable day (90 days ahead by default, from Settings). */
  maxDay: DateKey;
  value: DateRange;
  onChange: (value: DateRange) => void;
  /** Days the shop is closed: no pickup or return. */
  closedDays?: ReadonlySet<DateKey>;
  /** On a product page: days this item is not free. */
  unavailableDays?: ReadonlySet<DateKey>;
  productName?: string;
  /** Visible guidance and reasons ("Now choose your return day", "Sony A7 III is already booked..."). */
  onMessage?: (message: string, tone: "guide" | "problem") => void;
  /** Earliest day that can be chosen (default today). Admin uses past days too. */
  minDay?: DateKey;
  /** Other words for the two ends (admin: "first day" / "last day"). */
  words?: {
    start: string;
    end: string;
    chooseStart: string;
    chooseEnd: string;
  };
};

const WEEKDAYS = [
  ["M", "Monday"],
  ["T", "Tuesday"],
  ["W", "Wednesday"],
  ["T", "Thursday"],
  ["F", "Friday"],
  ["S", "Saturday"],
  ["S", "Sunday"],
] as const;

/**
 * Date range calendar. Tap pickup, then return. Months scroll down.
 * Pickup and return days are lenses (magenta circle, black ring), joined by a magenta-tint band.
 * Past, closed and too-far days are disabled. Days the item is not free are struck through,
 * and tapping one says why. Full keyboard use: arrows, Home/End, Page Up/Down, Enter/Space.
 */
export function DateRangeCalendar({
  today,
  maxDay,
  value,
  onChange,
  closedDays,
  unavailableDays,
  productName,
  onMessage,
  minDay,
  words,
}: Props) {
  const base = useMessages().calendar;
  const t = words
    ? {
        ...base,
        selectedPickup: words.start,
        selectedReturn: words.end,
        choosePickup: words.chooseStart,
        chooseReturn: words.chooseEnd,
        pickup: words.start,
        return: words.end,
      }
    : base;
  const first = minDay ?? today;
  const [focusKey, setFocusKey] = useState<DateKey>(value.start ?? today);
  const [message, setMessageState] = useState<string>(
    value.start && !value.end ? t.chooseReturn : t.choosePickup,
  );
  const setMessage = (m: string, tone: "guide" | "problem" = "guide") => {
    setMessageState(m);
    onMessage?.(m, tone);
  };
  const keyboardMoved = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const months = useMemo(() => {
    const list: DateKey[] = [];
    for (
      let m = firstOfMonth(first);
      compareKeys(m, maxDay) <= 0;
      m = addMonths(m, 1)
    )
      list.push(m);
    return list;
  }, [first, maxDay]);

  const isOutOfRange = (d: DateKey) =>
    compareKeys(d, first) < 0 || compareKeys(d, maxDay) > 0;

  // When earlier months are shown, open at the chosen month. Scroll only the list the calendar sits in.
  useEffect(() => {
    if (!minDay) return;
    const section = rootRef.current
      ?.querySelector(`button[data-day="${value.start ?? today}"]`)
      ?.closest("section");
    let box = rootRef.current?.parentElement ?? null;
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY))
      box = box.parentElement;
    if (section && box)
      box.scrollTop +=
        section.getBoundingClientRect().top -
        box.getBoundingClientRect().top -
        parseFloat(getComputedStyle(box).paddingTop);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the calendar opens
  }, []);
  const isClosed = (d: DateKey) => closedDays?.has(d) ?? false;
  const isUnavailable = (d: DateKey) => unavailableDays?.has(d) ?? false;
  const name = productName ?? "";

  // Keep keyboard focus on the focused day after arrow keys.
  useEffect(() => {
    if (!keyboardMoved.current) return;
    keyboardMoved.current = false;
    rootRef.current
      ?.querySelector<HTMLButtonElement>(`button[data-day="${focusKey}"]`)
      ?.focus();
  }, [focusKey]);

  function choose(d: DateKey) {
    setFocusKey(d);
    if (isOutOfRange(d)) return;
    if (isClosed(d)) {
      setMessage(fill(t.reasonClosed, { date: shortDayLabel(d) }), "problem");
      return;
    }
    if (isUnavailable(d)) {
      setMessage(
        fill(t.reasonBooked, { name, date: shortDayLabel(d) }),
        "problem",
      );
      return;
    }
    const { start, end } = value;
    if (!start || end || compareKeys(d, start) < 0) {
      onChange({ start: d, end: null });
      setMessage(t.chooseReturn);
      return;
    }
    // Every day from pickup to return must be free for this item.
    if (unavailableDays) {
      for (let x = start; compareKeys(x, d) <= 0; x = addDays(x, 1)) {
        if (unavailableDays.has(x)) {
          setMessage(fill(t.rangeBlocked, { name }), "problem");
          return;
        }
      }
    }
    onChange({ start, end: d });
    setMessage(
      `${t.pickup} ${shortDayLabel(start)}, ${t.return} ${shortDayLabel(d)}`,
    );
  }

  function onKeyDown(e: React.KeyboardEvent, d: DateKey) {
    let next: DateKey | null = null;
    switch (e.key) {
      case "ArrowLeft":
        next = addDays(d, -1);
        break;
      case "ArrowRight":
        next = addDays(d, 1);
        break;
      case "ArrowUp":
        next = addDays(d, -7);
        break;
      case "ArrowDown":
        next = addDays(d, 7);
        break;
      case "Home":
        next = addDays(d, -weekdayMonFirst(d));
        break;
      case "End":
        next = addDays(d, 6 - weekdayMonFirst(d));
        break;
      case "PageUp":
        next = addDays(d, -30);
        break;
      case "PageDown":
        next = addDays(d, 30);
        break;
      default:
        return;
    }
    e.preventDefault();
    if (compareKeys(next, first) < 0) next = first;
    if (compareKeys(next, maxDay) > 0) next = maxDay;
    keyboardMoved.current = true;
    setFocusKey(next);
  }

  const { start, end } = value;
  const tabStop = focusKey;

  return (
    <div ref={rootRef} className="flex flex-col gap-6">
      <p className="sr-only">{t.instructions}</p>
      <p aria-live="polite" className="sr-only">
        {message}
      </p>
      {months.map((m) => (
        <section key={m} aria-label={monthLabel(m)}>
          <h3 className="sticky top-0 z-10 bg-surface py-2 font-sans text-base font-semibold [font-stretch:100%]">
            {monthLabel(m)}
          </h3>
          <table
            role="grid"
            className="w-full table-fixed border-collapse"
            aria-label={monthLabel(m)}
          >
            <thead>
              <tr>
                {WEEKDAYS.map(([short, long], i) => (
                  <th
                    key={i}
                    scope="col"
                    abbr={long}
                    className="h-8 text-center text-xs font-medium text-muted"
                  >
                    <span aria-hidden>{short}</span>
                    <span className="sr-only">{long}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* Weeks that are wholly before the first day you can choose are left out: on a phone they
                  pushed this week below the fold. */}
              {monthGrid(m)
                .filter((week) =>
                  week.some((d) => d && compareKeys(d, first) >= 0),
                )
                .map((week, wi) => (
                  <tr key={wi}>
                    {week.map((d, di) => {
                      if (!d) return <td key={di} />;
                      const out = isOutOfRange(d);
                      const closed = isClosed(d);
                      const unavailable = isUnavailable(d);
                      const isStart = d === start;
                      const isEnd = d === end;
                      const between =
                        !!start &&
                        !!end &&
                        compareKeys(d, start) > 0 &&
                        compareKeys(d, end) < 0;
                      const lens = isStart || isEnd;
                      const band =
                        !!start &&
                        !!end &&
                        start !== end &&
                        (between || isStart || isEnd);
                      const states = [
                        d === today && t.today,
                        isStart && t.selectedPickup,
                        isEnd && t.selectedReturn,
                        between && t.inRange,
                        unavailable && t.unavailable,
                        closed && t.closed,
                      ].filter(Boolean);
                      return (
                        <td
                          key={di}
                          role="gridcell"
                          aria-selected={lens || between}
                          className="relative h-12 p-0"
                        >
                          {band && (
                            <span
                              aria-hidden
                              className={cn(
                                "absolute inset-y-1 bg-magenta-tint",
                                between && "inset-x-0",
                                isStart && "right-0 left-1/2",
                                isEnd && "right-1/2 left-0",
                              )}
                            />
                          )}
                          <button
                            type="button"
                            data-day={d}
                            tabIndex={d === tabStop ? 0 : -1}
                            aria-disabled={
                              out || closed || unavailable || undefined
                            }
                            aria-label={[longDayLabel(d), ...states].join(", ")}
                            onClick={() => choose(d)}
                            onKeyDown={(e) => onKeyDown(e, d)}
                            onFocus={() => setFocusKey(d)}
                            className={cn(
                              "relative mx-auto flex size-11 items-center justify-center rounded-full text-base tabular",
                              "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-magenta",
                              lens &&
                                "font-bold text-white shadow-[inset_0_0_0_3px_#BF3C7E,inset_0_0_0_7px_#000]",
                              lens
                                ? "bg-magenta"
                                : between
                                  ? "text-ink"
                                  : "hover:bg-off-white",
                              (out || closed) &&
                                !lens &&
                                "cursor-not-allowed text-muted/50",
                              unavailable &&
                                !lens &&
                                "cursor-not-allowed text-muted line-through decoration-2",
                            )}
                          >
                            {Number(d.slice(8, 10))}
                            {d === today && !lens && (
                              <span
                                aria-hidden
                                className="absolute bottom-1 size-1 rounded-full bg-ink"
                              />
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
