"use client";

import { Button } from "@/components/ui/Button";
import { useMessages } from "@/i18n/client";
import { useDates } from "./DatesProvider";

/** Opens the date sheet, where the pickup place is chosen. */
export function ChangePlaceButton({ label }: { label?: string }) {
  const t = useMessages();
  const { openDates } = useDates();
  return (
    <Button variant="secondary" onClick={() => openDates()}>
      {label ?? t.catalogue.changePlace}
    </Button>
  );
}
