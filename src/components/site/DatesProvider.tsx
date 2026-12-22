"use client";

import { createContext, useContext, useEffect, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useMessages } from "@/i18n/client";
import { addDays, type DateKey } from "@/lib/dates";
import { colomboDateKey } from "@/lib/format";
import { checkDates, isOpenDay, pickupAt, type ChosenDates, type DateRules } from "@/lib/catalogue/dates";
import { pickPlace, type Place } from "@/lib/catalogue/place";
import { placeNoticeText, tooSoonForPlace, type PlaceNotice } from "@/lib/catalogue/place-notice";
import { useChosenDates, useChosenPlaceSlug, writeChosenDates, writeChosenPlace } from "./dates-store";

// The calendar is only loaded when the sheet is opened (speed budget, spec 3A).
const DateSheet = dynamic(() => import("@/components/booking/DateSheet"), { ssr: false });

type OpenOptions = { productName?: string; busyDays?: { day: string; reason: "booked" | "maintenance" }[] };

type Ctx = {
  dates: ChosenDates | null;
  /** Chosen pickup place. */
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

type Props = { rules: DateRules; rulesByPlace?: Record<string, DateRules>; graceHours: number; places: Place[]; /** All gear at every place, each with its own notice. */ sharedStock?: boolean; placeNotice?: PlaceNotice; children: React.ReactNode };

export function DatesProvider({ rules: shopRules, rulesByPlace = {}, graceHours, places, sharedStock = false, placeNotice = {}, children }: Props) {
  const t = useMessages();
  const router = useRouter();
  const dates = useChosenDates();
  const place = pickPlace(useChosenPlaceSlug(), places);
  // Each branch has its own opening hours.
  const rulesFor = (slug?: string) => (slug && rulesByPlace[slug]) || shopRules;
  const rules = rulesFor(place.slug);
  const [sheet, setSheet] = useState<OpenOptions | null>(null);
  // The sheet is mounted on first use and then kept, so opening and closing only toggles it.
  const [mounted, setMounted] = useState<OpenOptions | null>(null);
  const [updating, startTransition] = useTransition();

  const today = mounted ? colomboDateKey(new Date()) : null;
  const maxDay = today ? addDays(today, rules.maxDaysAhead) : null;

  // The React compiler memoises these.
  const hoursFor = (slug?: string) => {
    const r = rulesFor(slug);
    const closedDays = new Set<DateKey>();
    if (today && maxDay) for (let d = today; d <= maxDay; d = addDays(d, 1)) if (!isOpenDay(d, r)) closedDays.add(d);
    return { opensAt: r.opensAt, closesAt: r.closesAt, closedDays };
  };

  // Owner decision (20 Dec 2026): a refresh starts with no dates. Moving between pages keeps them, and
  // the cart, checkout and booking pages keep them on refresh (a customer mid-booking must not lose them).
  useEffect(() => {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (nav?.type !== "reload" || /^\/(cart|checkout|booking)(\/|$)/.test(location.pathname)) return;
    if (!document.cookie.includes("cfy_dates=")) return;
    writeChosenDates(null);
    startTransition(() => router.refresh());
  }, [router]);

  const apply = (d: ChosenDates | null, placeSlug?: string) => {
    if (placeSlug) writeChosenPlace(placeSlug);
    writeChosenDates(d);
    startTransition(() => router.refresh());
  };

  const value: Ctx = {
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
  };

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
          hoursFor={hoursFor}
          unavailableDays={mounted.busyDays ? new Set(mounted.busyDays.map((b) => b.day)) : undefined}
          productName={mounted.productName}
          graceHours={graceHours}
          sharedStock={sharedStock}
          validate={(d, slug) => {
            const problem = checkDates(d, rulesFor(slug));
            if (problem) return t.site.datesProblem[problem];
            const at = pickPlace(slug, places);
            return sharedStock && tooSoonForPlace(placeNotice, at.slug, pickupAt(d)) ? placeNoticeText(t, placeNotice, at, places) : null;
          }}
        />
      )}
    </DatesContext.Provider>
  );
}
