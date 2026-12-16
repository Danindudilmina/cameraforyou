"use client";

import { CalendarDays } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { useDates } from "./DatesProvider";
import { DatesSummary } from "./DatesSummary";

/** "19 Dec to 21 Dec, 2 days [Edit]" bar that stays at the top of the catalogue on phones. */
export function DateBar() {
  const t = useMessages();
  const { dates, place, places, openDates } = useDates();
  return (
    <div className="sticky top-0 z-20 border-b border-line bg-surface md:hidden">
      <button type="button" onClick={() => openDates()} className="mx-auto flex min-h-12 w-full max-w-content items-center gap-3 px-4 text-left">
        <CalendarDays aria-hidden className="size-5 shrink-0" />
        <span className="min-w-0 flex-1 truncate">
          {places.length > 1 && <span className="font-semibold">{place.name} · </span>}
          {dates ? <DatesSummary dates={dates} /> : <span className="text-muted">{t.availability.chooseDates}</span>}
        </span>
        <span className="shrink-0 font-semibold text-magenta-dark underline underline-offset-4">{dates ? t.site.datesEdit : t.site.datesChoose}</span>
      </button>
    </div>
  );
}
