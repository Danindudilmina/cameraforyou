import { Ban, Camera, CircleAlert, CircleCheck, ClipboardCheck, Clock, Wrench, type LucideIcon } from "lucide-react";
import { colomboDateKey, colomboDateTime } from "@/lib/format";
import type { BookingStatus } from "./service";

/*
 * The one place that decides status colours (owner, 23 Dec 2026): the admin lists, the customer's
 * bookings and the calendar all read it, so a colour never means two things.
 *   amber = waiting on something, green = booked, blue = gear out with the customer,
 *   red = overdue, grey = ended, or a unit that is out of use or in maintenance.
 */
export type Tone = "success" | "warning" | "danger" | "info" | "neutral";
export type StatusKind = "waiting" | "booked" | "out" | "overdue" | "back" | "finished" | "ended" | "maintenance" | "block";

export const STATUS_LOOK: Record<StatusKind, { tone: Tone; Icon: LucideIcon }> = {
  waiting: { tone: "warning", Icon: Clock },
  booked: { tone: "success", Icon: CircleCheck },
  out: { tone: "info", Icon: Camera },
  overdue: { tone: "danger", Icon: CircleAlert },
  back: { tone: "warning", Icon: ClipboardCheck },
  finished: { tone: "neutral", Icon: CircleCheck },
  ended: { tone: "neutral", Icon: Ban },
  maintenance: { tone: "neutral", Icon: Wrench },
  block: { tone: "neutral", Icon: Ban },
};

export const TONE_TEXT: Record<Tone, string> = { success: "text-success", warning: "text-warning", danger: "text-danger", info: "text-info", neutral: "text-ink" };

const KIND: Record<BookingStatus, StatusKind> = {
  held: "waiting",
  awaiting_review: "waiting",
  awaiting_payment: "waiting",
  payment_review: "waiting",
  confirmed: "booked",
  picked_up: "out",
  returned: "back",
  closed: "finished",
  expired: "ended",
  rejected: "ended",
  cancelled: "ended",
  no_show: "ended",
};

/** Booked but never collected: from the day after pickup, as on admin Today ("Not collected"). Staff decide what happens to it. */
export function pickupMissed(status: BookingStatus, pickupAt: string, now: Date): boolean {
  return status === "confirmed" && new Date(pickupAt) < colomboDateTime(colomboDateKey(now), 0);
}

/** Gear still out after its return time plus the grace hours (Settings) is overdue, everywhere. */
export function statusKind(status: BookingStatus, returnAt: string, graceHours: number, now: Date): StatusKind {
  if (status === "picked_up" && new Date(returnAt).getTime() + graceHours * 3_600_000 < now.getTime()) return "overdue";
  return KIND[status];
}
