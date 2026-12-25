import { one } from "./cn";

/*
 * Alerts for the bell in the admin header. There is no table of their own: every alert to the shop is
 * already saved in message_log when its email goes out (sent or failed), so the bell reads those.
 */

export const NOTICE_KINDS = [
  "new_request",
  "new_booking",
  "new_booking_pay_later",
  "slip_uploaded",
  "slip_to_check",
  "cancelled",
  "extension_request",
  "overdue",
  "next_affected",
  "lost_booked",
  "lost_scanned",
  "card_paid",
  "card_problem",
] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];

export type Notice = { id: string; kind: NoticeKind; at: string; href: string; name: string | null; code: string | null; demo: boolean };

type Joined<T> = T | T[] | null;
export type NoticeRow = {
  id: string;
  template: string;
  subject: string | null;
  body: string | null;
  created_at: string;
  bookings: Joined<{ code: string; is_demo: boolean; customers: Joined<{ full_name: string }> }>;
};

/** One saved alert as a line in the bell, or null when it is not for this person or leads nowhere. */
export function toNotice(r: NoticeRow, role: "owner" | "staff"): Notice | null {
  // "owner_next_affected:CFY-1234" carries the booking at risk after the colon.
  const kind = r.template.replace(/^owner_/, "").split(":")[0] as NoticeKind;
  if (!NOTICE_KINDS.includes(kind)) return null;
  // Only the owner decides on requests (same as Today).
  if (kind === "new_request" && role !== "owner") return null;
  const base = { id: r.id, kind, at: r.created_at };
  if (kind === "lost_scanned") {
    const unit = /\/admin\/units\/([0-9a-f-]{36})/.exec(r.body ?? "")?.[1];
    return unit ? { ...base, href: `/admin/units/${unit}`, name: r.subject?.split(": ").pop() ?? null, code: null, demo: false } : null;
  }
  const b = one(r.bookings);
  if (!b) return null;
  const href = `/admin/bookings/${b.code}${kind === "extension_request" ? "#extension" : ""}`;
  return { ...base, href, name: one(b.customers)?.full_name ?? null, code: b.code, demo: b.is_demo };
}

/** How many arrived after the last one seen on this device. */
export function countNew(list: Notice[], seen: string | null): number {
  if (!seen) return 0;
  const t = Date.parse(seen);
  return list.filter((n) => Date.parse(n.at) > t).length;
}

/** Whole minutes or hours since, or null when it is over a day old (show the date instead). */
export function since(at: string, now: number): { unit: "now" | "min" | "hour"; n: number } | null {
  const min = Math.floor((now - Date.parse(at)) / 60_000);
  if (min < 1) return { unit: "now", n: 0 };
  if (min < 60) return { unit: "min", n: min };
  if (min < 24 * 60) return { unit: "hour", n: Math.floor(min / 60) };
  return null;
}
