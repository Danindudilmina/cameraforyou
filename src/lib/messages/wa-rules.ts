/*
 * WhatsApp safety rules with no server code, so the admin screens can check them again at the moment
 * staff tap (a page left open from 8:55 pm must not open a reminder at 9:10 pm).
 */
/** A "free again" alert older than this may be wrong: the gear could be booked again. */
export const WA_FREE_AGAIN_HOURS = 24;
export type WaBlock = "demo" | "quiet" | "old" | "notYet";
/** Saved when staff confirm the customer sent us a WhatsApp first (customer-started chat). */
export const WA_CUSTOMER_FIRST = "customer_first";

/** The +94 77 000 00xx series used by demo data. */
/** Which wording key explains each block. */
export const WA_BLOCK_TEXT = { demo: "blockDemo", quiet: "blockQuiet", old: "blockOld", notYet: "blockNotYet" } as const;

export function isTestNumber(phone: string): boolean {
  return /^\+947700000\d{2}$/.test(phone.replace(/\s/g, ""));
}

/** A secure address on a real domain (not localhost, not a home Wi-Fi IP). */
export function isPublicUrl(url: string): boolean {
  try {
    const u = new URL(url);
    const host = u.hostname;
    return u.protocol === "https:" && host !== "localhost" && host.includes(".") && !/^[\d.]+$/.test(host) && !host.includes(":");
  } catch {
    return false;
  }
}

/**
 * Test site (owner decision 20 Dec 2026): while the site runs on the home Wi-Fi or this computer
 * (before cameraforyou.lk is live), the night rule is off and Wi-Fi links stay in messages, so the owner
 * can test at any hour. Both switch back on by themselves once the site runs on its real https address.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const WA_TEST_SITE = !isPublicUrl(SITE_URL);

/** Automatic messages may be opened now: 8:00 am to 9:00 pm Colombo, or any time on the test site. */
export function waHoursOk(now = new Date()): boolean {
  return WA_TEST_SITE || inSendingHours(now);
}

/** 8:00 am to 9:00 pm in Colombo. */
export function inSendingHours(now = new Date()): boolean {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Colombo", hour: "2-digit", hourCycle: "h23" }).format(now));
  return h >= 8 && h < 21;
}
