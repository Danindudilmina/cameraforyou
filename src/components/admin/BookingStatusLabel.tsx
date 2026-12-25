import { StatusLabel } from "@/components/ui/StatusLabel";
import { getMessages } from "@/i18n";
import type { BookingStatus } from "@/lib/booking/service";
import { STATUS_LOOK, statusKind } from "@/lib/booking/status-look";

/** A booking's status in staff words. Colours come from status-look, shared with the calendar and the customer's side. */
export function BookingStatusLabel({ status, pickupAt, returnAt, graceHours, now, size, className }: { status: BookingStatus; pickupAt: string; returnAt: string; graceHours: number; now: Date; size?: "label" | "tag"; className?: string }) {
  const t = getMessages().admin.bookings;
  const kind = statusKind({ status, pickupAt, returnAt }, graceHours, now);
  return (
    <StatusLabel {...STATUS_LOOK[kind]} size={size} className={className}>
      {kind === "overdue" ? t.overdue : kind === "missed" ? t.missed : t.status[status]}
    </StatusLabel>
  );
}
