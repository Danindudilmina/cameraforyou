"use client";

import { createContext, useContext, useEffect, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { afterDialogClosed } from "@/components/ui/useModalDialog";
import { useMessages } from "@/i18n/client";
import { addDays, type DateKey } from "@/lib/dates";
import { colomboDateKey } from "@/lib/format";
import { checkDates, isOpenDay, type ChosenDates, type DateRules } from "@/lib/catalogue/dates";
import { pickPlace, type Place } from "@/lib/catalogue/place";
import { useChosenDates, useChosenPlaceSlug, writeChosenDates, writeChosenPlace } from "./dates-store";

// The calendar is only loaded when the sheet is opened (speed budget, spec 3A).
const DateSheet = dynamic(() => import("@/components/booking/DateSheet"), { ssr: false });

type OpenOptions = { productName?: string; busyDays?: { day: string; reason: "booked" | "maintenance" }[]; /** The button shows the gear that is free on the dates (home page). */ thenGear?: boolean };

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

type Props = { rules: DateRules; rulesByPlace?: Record<string, DateRules>; graceHours: number; places: Place[]; children: React.ReactNode };

export function DatesProvider({ rules: shopRules, rulesByPlace = {}, graceHours, places, children }: Props) {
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

  const apply = (d: ChosenDates | null, placeSlug?: string, thenGear = false) => {
    if (placeSlug) writeChosenPlace(placeSlug);
    writeChosenDates(d);
    // The closing sheet takes one step back in the history: going on before that would be undone.
    if (thenGear) afterDialogClosed(() => startTransition(() => router.push("/gear")));
    else startTransition(() => router.refresh());
  };

  const value: Ctx = {
    dates,
    place,
    places,
    rules,
    graceHours,
    updating,
    openDates: (opts) => {
      // On the home page the next step is always the gear list (owner, 25 Dec 2026).
      const o = { thenGear: !opts?.productName && location.pathname === "/", ...opts };
      setSheet(o);
      setMounted(o);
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
            apply(d, placeSlug, mounted.thenGear);
          }}
          initial={dates ?? undefined}
          places={places}
          initialPlace={place.slug}
          today={today}
          maxDay={maxDay}
          hoursFor={hoursFor}
          unavailableDays={mounted.busyDays ? new Set(mounted.busyDays.map((b) => b.day)) : undefined}
          productName={mounted.productName}
          confirmLabel={mounted.thenGear ? t.home.seeGear : undefined}
          graceHours={graceHours}
          validate={(d, slug) => {
            const problem = checkDates(d, rulesFor(slug));
            return problem ? t.site.datesProblem[problem] : null;
          }}
        />
      )}
    </DatesContext.Provider>
  );
}
