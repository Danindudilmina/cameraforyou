import { StatusLabel } from "@/components/ui/StatusLabel";
import { getMessages } from "@/i18n";
import type { BookingStatus } from "@/lib/booking/service";
import { STATUS_LOOK, statusKind } from "@/lib/booking/status-look";

/** A booking's status in staff words. Colours come from status-look, shared with the calendar and the customer's side. */
export function BookingStatusLabel({ status, returnAt, graceHours, now, className }: { status: BookingStatus; returnAt: string; graceHours: number; now: Date; className?: string }) {
  const t = getMessages().admin.bookings;
  const kind = statusKind(status, returnAt, graceHours, now);
  return (
    <StatusLabel {...STATUS_LOOK[kind]} className={className}>
      {kind === "overdue" ? t.overdue : t.status[status]}
    </StatusLabel>
  );
}
