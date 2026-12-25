import { Ban, CalendarX2, Camera, CircleAlert, CircleCheck, ClipboardCheck, Clock, Wrench, type LucideIcon } from "lucide-react";
import { colomboDateKey, colomboDateTime } from "@/lib/format";
import type { BookingStatus } from "./service";

/*
 * The one place that decides status colours (owner, 23 Dec 2026): the admin lists, the customer's
 * bookings and the calendar all read it, so a colour never means two things.
 *   amber = waiting on something (also a pickup nobody came for), green = booked, blue = gear out with the customer,
 *   red = overdue, grey = ended, or a unit that is out of use or in maintenance.
 */
export type Tone = "success" | "warning" | "danger" | "info" | "neutral";
export type StatusKind = "waiting" | "booked" | "missed" | "out" | "overdue" | "back" | "finished" | "ended" | "maintenance" | "block";

export const STATUS_LOOK: Record<StatusKind, { tone: Tone; Icon: LucideIcon }> = {
  waiting: { tone: "warning", Icon: Clock },
  booked: { tone: "success", Icon: CircleCheck },
  missed: { tone: "warning", Icon: CalendarX2 },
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

/**
 * A booking's kind right now, everywhere. Booked but not collected is "missed" from the day after pickup, until staff
 * decide what happens to it. Gear still out after its return time plus the grace hours (Settings) is overdue.
 */
export function statusKind(b: { status: BookingStatus; pickupAt: string; returnAt: string }, graceHours: number, now: Date): StatusKind {
  if (b.status === "confirmed" && new Date(b.pickupAt) < colomboDateTime(colomboDateKey(now), 0)) return "missed";
  if (b.status === "picked_up" && new Date(b.returnAt).getTime() + graceHours * 3_600_000 < now.getTime()) return "overdue";
  return KIND[b.status];
}
