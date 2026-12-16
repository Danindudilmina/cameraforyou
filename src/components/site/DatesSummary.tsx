"use client";

import { useMessages } from "@/i18n/client";
import { fill, plural } from "@/i18n/fill";
import { shortDayLabel } from "@/lib/dates";
import { chargedDays } from "@/lib/rental-days";
import { pickupAt, returnAt, type ChosenDates } from "@/lib/catalogue/dates";
import { useDates } from "./DatesProvider";

/** "Sat 19 Dec to Mon 21 Dec, 2 days" */
export function DatesSummary({ dates }: { dates: ChosenDates }) {
  const t = useMessages();
  const { graceHours } = useDates();
  const days = chargedDays(pickupAt(dates), returnAt(dates), graceHours);
  return (
    <span className="tabular">
      {fill(t.site.datesSummary, { from: shortDayLabel(dates.start), to: shortDayLabel(dates.end), days: plural(t.common.days, days) })}
    </span>
  );
}

/** Two lines for the narrow dates bar: "Moratuwa · 2 days" above "Mon 28 Dec to Wed 30 Dec". */
export function DatesTwoLines({ dates, place }: { dates: ChosenDates; place: string | null }) {
  const t = useMessages();
  const { graceHours } = useDates();
  const days = chargedDays(pickupAt(dates), returnAt(dates), graceHours);
  return (
    <>
      <span className="truncate text-sm font-semibold">{[place, plural(t.common.days, days)].filter(Boolean).join(" · ")}</span>
      <span className="tabular truncate">{fill(t.site.datesRange, { from: shortDayLabel(dates.start), to: shortDayLabel(dates.end) })}</span>
    </>
  );
}
