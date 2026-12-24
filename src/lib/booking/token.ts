import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/*
 * Private booking links: /booking/CFY-7K4M?k=<token>. The token is an HMAC of the booking id with a
 * server secret, so the server can put it in any later email; the database keeps only its SHA-256.
 * The booking code alone never opens the page.
 */
function secret(): string {
  const s = process.env.BOOKING_LINK_SECRET;
  if (!s || s.length < 32) throw new Error("BOOKING_LINK_SECRET is missing or too short in .env.local");
  return s;
}

export function bookingToken(bookingId: string): string {
  return createHmac("sha256", secret()).update(`booking:${bookingId}`).digest("base64url");
}

/** Marks what a device put aside for this number, without keeping the number there. Opens nothing. */
export function deviceTag(phone: string): string {
  return createHmac("sha256", secret()).update(`device:${phone}`).digest("base64url").slice(0, 24);
}

/** A number checked on this device, signed so nobody can write one themselves and skip the limit on checks. */
export function signNumber(phone: string): string {
  return `${phone}.${createHmac("sha256", secret()).update(`number:${phone}`).digest("base64url")}`;
}

export function readSignedNumber(value: string | undefined): string | null {
  if (!value || value.length > 100) return null;
  const phone = value.slice(0, value.indexOf("."));
  const a = Buffer.from(value);
  const b = Buffer.from(signNumber(phone));
  return a.length === b.length && timingSafeEqual(a, b) ? phone : null;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function tokenMatches(token: string | null | undefined, storedHash: string): boolean {
  if (!token || token.length > 100) return false;
  const a = Buffer.from(hashToken(token), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

/** The link given to someone who opened the booking by number: the same page, but never the signed agreement. */
export function shareToken(bookingId: string): string {
  return createHmac("sha256", secret()).update(`share:${bookingId}`).digest("base64url");
}

export function shareUrl(code: string, bookingId: string): string {
  return `${siteUrl()}/booking/${code}?k=${shareToken(bookingId)}`;
}

export function bookingUrl(code: string, bookingId: string): string {
  return `${siteUrl()}/booking/${code}?k=${bookingToken(bookingId)}`;
}
