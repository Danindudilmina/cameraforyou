/*
 * WhatsApp safety rules with no server code, so the admin screens can check them again at the moment
 * staff tap (a page left open from 8:55 pm must not open a reminder at 9:10 pm).
 */
export const WA_NEW_CHATS_PER_DAY = 8;
/** A "free again" alert older than this may be wrong: the gear could be booked again. */
export const WA_FREE_AGAIN_HOURS = 24;
export type WaBlock = "demo" | "quiet" | "limit" | "old";

/** The +94 77 000 00xx series used by demo data. */
export function isTestNumber(phone: string): boolean {
  return /^\+947700000\d{2}$/.test(phone.replace(/\s/g, ""));
}

/** 8:00 am to 9:00 pm in Colombo. */
export function inSendingHours(now = new Date()): boolean {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Colombo", hour: "2-digit", hourCycle: "h23" }).format(now));
  return h >= 8 && h < 21;
}
