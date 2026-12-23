/**
 * Formatting helpers. Every date and time is shown in Asia/Colombo, whatever the device's time zone.
 * Money is whole rupees, shown as "Rs 4,500".
 */

export const TIME_ZONE = "Asia/Colombo";

const rsFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** 4500 -> "Rs 4,500". Money is always whole rupees. */
export function formatRs(amount: number): string {
  if (!Number.isFinite(amount)) throw new Error("formatRs: amount must be a number");
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? "-" : "";
  return `${sign}Rs ${rsFormat.format(Math.abs(rounded))}`;
}

/**
 * A deposit for a message: "Rs 25,000", or "" when there is none (deposits switched off, or none
 * on this booking). Messages use "{deposit?…|…}" to leave the deposit words out when it is "".
 */
export function depositText(amount: number): string {
  return amount > 0 ? formatRs(amount) : "";
}

function parts(date: Date) {
  const p = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => p.find((x) => x.type === type)?.value ?? "";
  return {
    weekday: get("weekday"),
    day: get("day"),
    month: get("month"),
    year: get("year"),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

/** "Sat 19 Dec" */
export function formatDay(date: Date): string {
  const { weekday, day, month } = parts(date);
  return `${weekday} ${day} ${month}`;
}

/**
 * Time of day. Full: "9:00 am", "5:30 pm". Compact: "9am", "5:30pm".
 */
export function formatTime(date: Date, style: "full" | "compact" = "full"): string {
  const { hour, minute } = parts(date);
  const suffix = hour < 12 ? "am" : "pm";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const mm = String(minute).padStart(2, "0");
  if (style === "compact") return minute === 0 ? `${h12}${suffix}` : `${h12}:${mm}${suffix}`;
  return `${h12}:${mm} ${suffix}`;
}

/** "Sat 19 Dec 9:00 am". Midnight says so: "12:00 am" alone is easy to read as noon. */
export function formatDayTime(date: Date): string {
  const time = formatTime(date);
  return `${formatDay(date)} ${time}${time === "12:00 am" ? " (midnight)" : ""}`;
}

/** Calendar day in Colombo as "YYYY-MM-DD". */
export function colomboDateKey(date: Date): string {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  return p; // en-CA formats as YYYY-MM-DD
}

/**
 * The exact moment for a Colombo calendar day and time.
 * Sri Lanka has no daylight saving, so the offset is always +05:30.
 */
export function colomboDateTime(dateKey: string, hour: number, minute = 0): Date {
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return new Date(`${dateKey}T${hh}:${mm}:00+05:30`);
}

/**
 * Sri Lankan mobile numbers. Accepts "0767003456", "076 700 3456", "+94767003456", "94767003456".
 * Returns the one stored format, "+94767003456", or null if it is not a valid Sri Lankan mobile number.
 */
export function normalizeSriLankanMobile(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, "");
  let national: string | null = null;
  if (/^\+947\d{8}$/.test(digits)) national = digits.slice(3);
  else if (/^947\d{8}$/.test(digits)) national = digits.slice(2);
  else if (/^07\d{8}$/.test(digits)) national = digits.slice(1);
  else if (/^7\d{8}$/.test(digits)) national = digits;
  return national ? `+94${national}` : null;
}

/** "+94767003456" -> "076 700 3456" for display. */
export function formatSriLankanMobile(e164: string): string {
  const n = e164.replace(/^\+94/, "0");
  return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
}

/** Value for a datetime-local field, in Colombo time: "2026-12-22T10:00". */
export function colomboLocalInput(date: Date): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const g = (t: Intl.DateTimeFormatPartTypes) => p.find((x) => x.type === t)?.value ?? "";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}
