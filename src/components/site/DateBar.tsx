"use client";

import { CalendarDays } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { useDates } from "./DatesProvider";
import { DatesTwoLines } from "./DatesSummary";

/** "19 Dec to 21 Dec, 2 days [Edit]" bar that stays at the top of the catalogue on phones and tablets (the header shows the dates on computers). */
export function DateBar() {
  const t = useMessages();
  const { dates, place, places, openDates } = useDates();
  return (
    <div className="sticky top-0 z-20 border-b border-line bg-surface md:top-14 lg:hidden">
      <button type="button" onClick={() => openDates()} className="mx-auto flex min-h-12 w-full max-w-content items-center gap-3 px-4 text-left">
        <CalendarDays aria-hidden className="size-5 shrink-0" />
        {/* Place on its own line, so the full dates fit at 360px instead of being cut off. */}
        <span className="flex min-w-0 flex-1 flex-col py-1.5 leading-tight">
          {dates ? (
            <DatesTwoLines dates={dates} place={places.length > 1 ? place.name : null} />
          ) : (
            <>
              {places.length > 1 && <span className="truncate text-sm font-semibold">{place.name}</span>}
              <span className="truncate text-muted">{t.availability.chooseDates}</span>
            </>
          )}
        </span>
        <span className="shrink-0 font-semibold text-magenta-dark underline underline-offset-4">{dates ? t.site.datesEdit : t.site.datesChoose}</span>
      </button>
    </div>
  );
}
