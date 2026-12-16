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
  opensAt: number; // minutes from midnight
  closesAt: number;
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
