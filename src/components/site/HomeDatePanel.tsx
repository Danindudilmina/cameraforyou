"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { useMessages } from "@/i18n/client";
import { shortDayLabel } from "@/lib/dates";
import { clockLabel } from "@/lib/catalogue/hours";
import { useDates } from "./DatesProvider";

/** White date panel in the home hero: pickup, return, location and the one main button. */
export function HomeDatePanel() {
  const t = useMessages();
  const router = useRouter();
  const { dates, place, places, openDates, updating } = useDates();

  const row = (label: string, value: string | null, onTap?: () => void) => (
    <button
      type="button"
      onClick={onTap}
      disabled={!onTap}
      className="flex min-h-12 w-full items-center justify-between gap-3 border-b border-line text-left last:border-b-0 enabled:hover:bg-off-white"
    >
      <span className="text-sm text-muted">{label}</span>
      <span className={value ? "font-semibold tabular" : "font-medium text-magenta-dark underline underline-offset-4"}>
        {value ?? t.home.notChosen}
      </span>
    </button>
  );

  return (
    <div className="rounded-card bg-surface p-4 text-ink shadow-[0_0_0_1px_var(--color-line)]">
      <div className="flex flex-col">
        {row(t.home.pickup, dates ? `${shortDayLabel(dates.start)} ${clockLabel(dates.pickupMinutes)}` : null, () => openDates())}
        {row(t.home.return, dates ? `${shortDayLabel(dates.end)} ${clockLabel(dates.returnMinutes)}` : null, () => openDates())}
        {row(t.home.from, place.name, places.length > 1 ? () => openDates() : undefined)}
      </div>
      <Button
        size="lg"
        className="mt-3"
        loading={updating}
        onClick={() => {
          if (dates) router.push("/gear");
          else openDates();
        }}
      >
        {t.home.seeGear}
      </Button>
    </div>
  );
}
