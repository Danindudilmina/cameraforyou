"use client";

import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { useDates } from "./DatesProvider";

type Busy = { day: string; reason: "booked" | "maintenance" }[];

/** Opens the date sheet with this product's busy days struck through. */
export function ProductDatesButton({ productName, busyDays, label, variant = "secondary", size = "md", className }: {
  productName: string;
  busyDays: Busy;
  label: string;
  variant?: "primary" | "secondary";
  size?: "md" | "lg";
  className?: string;
}) {
  const { openDates, updating } = useDates();
  return (
    <Button variant={variant} size={size} className={className} loading={updating} onClick={() => openDates({ productName, busyDays })}>
      {variant === "secondary" && <CalendarDays aria-hidden className="size-5" />}
      {label}
    </Button>
  );
}

/** Date line shown in the booking panel: "Thu 17 Dec 9:00 am -> Fri 18 Dec 9:00 am", tap to change. */
export function ProductDatesLine({ productName, busyDays, from, to }: { productName: string; busyDays: Busy; from: string; to: string }) {
  const t = useMessages();
  const { place, places, openDates } = useDates();
  return (
    <button
      type="button"
      onClick={() => openDates({ productName, busyDays })}
      className="flex min-h-12 w-full items-center justify-between gap-3 rounded-card border border-muted/70 bg-surface px-3 text-left"
    >
      <span className="flex items-center gap-2 py-2">
        <CalendarDays aria-hidden className="size-5 shrink-0" />
        <span className="flex flex-col font-medium tabular">
          {places.length > 1 && <span className="text-sm font-normal text-muted">{fill(t.checkout.review.pickupFrom, { place: place.name })}</span>}
          <span>{from} →</span>
          <span>{to}</span>
        </span>
      </span>
      <span className="shrink-0 text-sm font-semibold text-magenta-dark underline underline-offset-4">{t.site.datesEdit}</span>
    </button>
  );
}
