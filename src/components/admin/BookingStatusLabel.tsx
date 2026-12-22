import { Ban, Camera, CircleAlert, CircleCheck, ClipboardCheck, Clock, type LucideIcon } from "lucide-react";
import { StatusLabel, type Tone } from "@/components/ui/StatusLabel";
import { getMessages } from "@/i18n";
import type { BookingStatus } from "@/lib/booking/service";

/*
 * One colour per kind of booking status, the same as the calendar: amber = waiting on something,
 * green = booked, blue = gear out with the customer, red = overdue, grey = ended.
 */
const LOOK: Record<BookingStatus, { tone: Tone; Icon: LucideIcon }> = {
  held: { tone: "warning", Icon: Clock },
  awaiting_review: { tone: "warning", Icon: Clock },
  awaiting_payment: { tone: "warning", Icon: Clock },
  payment_review: { tone: "warning", Icon: Clock },
  confirmed: { tone: "success", Icon: CircleCheck },
  picked_up: { tone: "info", Icon: Camera },
  returned: { tone: "warning", Icon: ClipboardCheck },
  closed: { tone: "neutral", Icon: CircleCheck },
  expired: { tone: "neutral", Icon: Clock },
  rejected: { tone: "neutral", Icon: Ban },
  cancelled: { tone: "neutral", Icon: Ban },
  no_show: { tone: "neutral", Icon: Ban },
};

/** A booking's status in staff words. Gear still out after its return time (plus the grace hours) is Overdue. */
export function BookingStatusLabel({ status, returnAt, graceHours, now, className }: { status: BookingStatus; returnAt: string; graceHours: number; now: Date; className?: string }) {
  const t = getMessages().admin.bookings;
  const overdue = status === "picked_up" && new Date(returnAt).getTime() + graceHours * 3_600_000 < now.getTime();
  const look = overdue ? { tone: "danger" as const, Icon: CircleAlert } : LOOK[status];
  return (
    <StatusLabel tone={look.tone} Icon={look.Icon} className={className}>
      {overdue ? t.overdue : t.status[status]}
    </StatusLabel>
  );
}
