/**
 * Calendar arithmetic on date keys ("YYYY-MM-DD"). Keys are plain calendar days in Colombo,
 * so this code never depends on the device's time zone.
 */

export type DateKey = string;

function toUtc(key: DateKey): Date {
  return new Date(`${key}T00:00:00Z`);
}

function fromUtc(d: Date): DateKey {
  return d.toISOString().slice(0, 10);
}

export function addDays(key: DateKey, days: number): DateKey {
  const d = toUtc(key);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

export function compareKeys(a: DateKey, b: DateKey): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function daysBetween(from: DateKey, to: DateKey): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000);
}

/** 0 = Monday ... 6 = Sunday */
export function weekdayMonFirst(key: DateKey): number {
  return (toUtc(key).getUTCDay() + 6) % 7;
}

export function monthKey(key: DateKey): string {
  return key.slice(0, 7);
}

export function firstOfMonth(key: DateKey): DateKey {
  return `${key.slice(0, 7)}-01`;
}

export function addMonths(key: DateKey, months: number): DateKey {
  const d = toUtc(firstOfMonth(key));
  d.setUTCMonth(d.getUTCMonth() + months);
  return fromUtc(d);
}

/**
 * Weeks of a month for a Monday-first calendar. Days outside the month are null.
 */
export function monthGrid(anyDayInMonth: DateKey): (DateKey | null)[][] {
  const first = firstOfMonth(anyDayInMonth);
  const next = addMonths(first, 1);
  const total = daysBetween(first, next);
  const lead = weekdayMonFirst(first);
  const cells: (DateKey | null)[] = Array.from({ length: lead }, () => null);
  for (let i = 0; i < total; i++) cells.push(addDays(first, i));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (DateKey | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const shortDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const shortMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "December 2026" */
export function monthLabel(key: DateKey): string {
  return `${monthNames[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
}

/** "Sat 19 Dec" */
export function shortDayLabel(key: DateKey): string {
  return `${shortDays[weekdayMonFirst(key)]} ${Number(key.slice(8, 10))} ${shortMonths[Number(key.slice(5, 7)) - 1]}`;
}

/** "Sat 19 Dec", or "Sun 3 Jan 2027" when it is not this year: staff can move a booking far, so a wrong year must show. */
export function dayLabelWithYear(key: DateKey, today: DateKey): string {
  return key.slice(0, 4) === today.slice(0, 4) ? shortDayLabel(key) : `${shortDayLabel(key)} ${key.slice(0, 4)}`;
}

/** "Saturday 19 December 2026" for screen readers. */
export function longDayLabel(key: DateKey): string {
  const long = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  return `${long[weekdayMonFirst(key)]} ${Number(key.slice(8, 10))} ${monthNames[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
}
