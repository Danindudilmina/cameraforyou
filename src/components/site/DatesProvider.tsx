"use client";

import { createContext, useCallback, useContext, useMemo, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useMessages } from "@/i18n/client";
import { addDays, type DateKey } from "@/lib/dates";
import { colomboDateKey } from "@/lib/format";
import { checkDates, isOpenDay, type ChosenDates, type DateRules } from "@/lib/catalogue/dates";
import { pickPlace, type Place } from "@/lib/catalogue/place";
import { useChosenDates, useChosenPlaceSlug, writeChosenDates, writeChosenPlace } from "./dates-store";

// The calendar is only loaded when the sheet is opened (speed budget, spec 3A).
const DateSheet = dynamic(() => import("@/components/booking/DateSheet"), { ssr: false });

type OpenOptions = { productName?: string; busyDays?: { day: string; reason: "booked" | "maintenance" }[] };

type Ctx = {
  dates: ChosenDates | null;
  /** Chosen pickup place (each place has its own gear). */
  place: Place;
  places: Place[];
  rules: DateRules;
  graceHours: number;
  /** True while the page refreshes for new dates. */
  updating: boolean;
  openDates: (opts?: OpenOptions) => void;
  clearDates: () => void;
};

const DatesContext = createContext<Ctx | null>(null);

export function useDates(): Ctx {
  const ctx = useContext(DatesContext);
  if (!ctx) throw new Error("useDates must be used inside <DatesProvider>");
  return ctx;
}

export function DatesProvider({ rules, graceHours, places, children }: { rules: DateRules; graceHours: number; places: Place[]; children: React.ReactNode }) {
  const t = useMessages();
  const router = useRouter();
  const dates = useChosenDates();
  const place = pickPlace(useChosenPlaceSlug(), places);
  const [sheet, setSheet] = useState<OpenOptions | null>(null);
  // The sheet is mounted on first use and then kept, so opening and closing only toggles it.
  const [mounted, setMounted] = useState<OpenOptions | null>(null);
  const [updating, startTransition] = useTransition();

  const today = mounted ? colomboDateKey(new Date()) : null;
  const maxDay = today ? addDays(today, rules.maxDaysAhead) : null;

  const closedDays = useMemo(() => {
    const set = new Set<DateKey>();
    if (!today || !maxDay) return set;
    for (let d = today; d <= maxDay; d = addDays(d, 1)) if (!isOpenDay(d, rules)) set.add(d);
    return set;
  }, [today, maxDay, rules]);

  const apply = useCallback(
    (d: ChosenDates | null, placeSlug?: string) => {
      if (placeSlug) writeChosenPlace(placeSlug);
      writeChosenDates(d);
      startTransition(() => router.refresh());
    },
    [router],
  );

  const value = useMemo<Ctx>(
    () => ({
      dates,
      place,
      places,
      rules,
      graceHours,
      updating,
      openDates: (opts) => {
        setSheet(opts ?? {});
        setMounted(opts ?? {});
      },
      clearDates: () => apply(null),
    }),
    [dates, place, places, rules, graceHours, updating, apply],
  );

  return (
    <DatesContext.Provider value={value}>
      {children}
      {mounted && today && maxDay && (
        <DateSheet
          key={mounted.productName ?? "site"}
          open={sheet !== null}
          onClose={() => setSheet(null)}
          onConfirm={(d, placeSlug) => {
            setSheet(null);
            apply(d, placeSlug);
          }}
          initial={dates ?? undefined}
          places={places}
          initialPlace={place.slug}
          today={today}
          maxDay={maxDay}
          opensAt={rules.opensAt}
          closesAt={rules.closesAt}
          closedDays={closedDays}
          unavailableDays={mounted.busyDays ? new Set(mounted.busyDays.map((b) => b.day)) : undefined}
          productName={mounted.productName}
          graceHours={graceHours}
          validate={(d) => {
            const problem = checkDates(d, rules);
            return problem ? t.site.datesProblem[problem] : null;
          }}
        />
      )}
    </DatesContext.Provider>
  );
}
