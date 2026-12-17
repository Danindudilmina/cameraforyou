/**
 * The customer's chosen rental dates. Kept in a cookie so every page can show availability and
 * the total for those dates. Checked against the rules in Settings every time it is read:
 * a stale or tampered value is simply treated as "no dates chosen".
 */
import { addDays, compareKeys, weekdayMonFirst, type DateKey } from "@/lib/dates";
import { colomboDateKey, colomboDateTime } from "@/lib/format";

export const DATES_COOKIE = "cfy_dates";

export type ChosenDates = {
  start: DateKey;
  end: DateKey;
  pickupMinutes: number;
  returnMinutes: number;
};

export type DateRules = {
  opensAt: number; // minutes from midnight (pickup/return times are on the half hour)
  closesAt: number; // last pickup/return time; 23:30 when open 24 hours
  /** Open round the clock on open days. */
  allDay?: boolean;
  openDays: number[]; // 1 = Monday ... 7 = Sunday
  closedDates: string[];
  maxDaysAhead: number;
};

const PART = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/;

function minutes(h: string, m: string) {
  return Number(h) * 60 + Number(m);
}

const hhmm = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

export function serializeDates(d: ChosenDates): string {
  return `${d.start}T${hhmm(d.pickupMinutes)}~${d.end}T${hhmm(d.returnMinutes)}`;
}

export function parseDates(raw: string | undefined | null): ChosenDates | null {
  if (!raw || raw.length > 40) return null;
  const [a, b] = raw.split("~");
  const pa = a?.match(PART);
  const pb = b?.match(PART);
  if (!pa || !pb) return null;
  return { start: pa[1], end: pb[1], pickupMinutes: minutes(pa[2], pa[3]), returnMinutes: minutes(pb[2], pb[3]) };
}

export function pickupAt(d: ChosenDates): Date {
  return colomboDateTime(d.start, Math.floor(d.pickupMinutes / 60), d.pickupMinutes % 60);
}
export function returnAt(d: ChosenDates): Date {
  return colomboDateTime(d.end, Math.floor(d.returnMinutes / 60), d.returnMinutes % 60);
}

export function isOpenDay(day: DateKey, rules: DateRules): boolean {
  return rules.openDays.includes(weekdayMonFirst(day) + 1) && !rules.closedDates.includes(day);
}

/** Returns the reason the dates cannot be used, or null if they are fine. */
export function checkDates(d: ChosenDates, rules: DateRules, now = new Date()): "past" | "too-far" | "closed" | "hours" | "order" | null {
  const p = pickupAt(d);
  const r = returnAt(d);
  if (Number.isNaN(p.getTime()) || Number.isNaN(r.getTime())) return "order";
  if (r <= p) return "order";
  if (p <= now) return "past";
  const lastDay = addDays(colomboDateKey(now), rules.maxDaysAhead);
  if (compareKeys(d.start, lastDay) > 0 || compareKeys(d.end, lastDay) > 0) return "too-far";
  if (!isOpenDay(d.start, rules) || !isOpenDay(d.end, rules)) return "closed";
  for (const m of [d.pickupMinutes, d.returnMinutes]) {
    if (m < rules.opensAt || m > rules.closesAt || m % 30 !== 0) return "hours";
  }
  return null;
}

/** Parse and check in one step. */
export function validDates(raw: string | undefined | null, rules: DateRules, now = new Date()): ChosenDates | null {
  const d = parseDates(raw);
  return d && checkDates(d, rules, now) === null ? d : null;
}

/** One branch's hours as saved in Settings ("branch_hours"). */
export type BranchHours = { days: number[]; open: string; close: string; all_day: boolean };

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

/** The date rules for one branch: its own days and times, plus the shop-wide closed dates and limits. */
export function branchRules(h: BranchHours, shop: { closedDates: string[]; maxDaysAhead: number }): DateRules {
  return h.all_day
    ? { opensAt: 0, closesAt: 23 * 60 + 30, allDay: true, openDays: h.days, closedDates: shop.closedDates, maxDaysAhead: shop.maxDaysAhead }
    : { opensAt: toMin(h.open), closesAt: toMin(h.close), openDays: h.days, closedDates: shop.closedDates, maxDaysAhead: shop.maxDaysAhead };
}

/** Is the branch open at this moment (Colombo time)? Open 24 hours means the whole of every open day. */
export function isOpenAt(t: Date, rules: DateRules): boolean {
  const day = colomboDateKey(t);
  if (!isOpenDay(day, rules)) return false;
  if (rules.allDay) return true;
  const [hh, mm] = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Colombo" }).format(t).split(":").map(Number);
  const m = hh * 60 + mm;
  return m >= rules.opensAt && m < Math.max(rules.closesAt, rules.opensAt + 1);
}

/** The next moment the branch opens at or after t (t itself if open then). Null if closed for the next 60 days. */
export function nextOpenAt(t: Date, rules: DateRules): Date | null {
  if (isOpenAt(t, rules)) return t;
  let day = colomboDateKey(t);
  for (let i = 0; i < 60; i++, day = addDays(day, 1)) {
    if (!isOpenDay(day, rules)) continue;
    const open = colomboDateTime(day, Math.floor(rules.opensAt / 60), rules.opensAt % 60);
    if (open >= t) return open;
  }
  return null;
}

/** Default time in the picker: 9:00 am when the branch is open then, otherwise its opening time. */
export function defaultTime(rules: Pick<DateRules, "opensAt" | "closesAt">): number {
  return 540 >= rules.opensAt && 540 <= rules.closesAt ? 540 : rules.opensAt;
}
