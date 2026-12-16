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
