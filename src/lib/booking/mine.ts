import "server-only";
import { cookies } from "next/headers";
import { one } from "@/lib/cn";
import { createAdminClient } from "@/lib/supabase/admin";
import { mergeMine, parseMine, serializeMine, type MineEntry } from "./mine-list";
import { provesOwner } from "./own-device";
import type { BookingStatus } from "./service";
import { bookingToken, readSignedNumber, signNumber, tokenMatches } from "./token";

/*
 * Bookings made on this phone. A private (httpOnly) cookie keeps each booking's code with its link
 * key, so the Booking tab can list them and the checkout steps know the booking is this person's.
 * Keys are checked against the booking every time; a copied code alone opens nothing.
 */
const MINE_COOKIE = "cfy_mine";
/** Put aside by "Remove your details": never listed or used, until the same number is entered here again. */
const AWAY_COOKIE = "cfy_away";
/** The number last entered here: its bookings are listed on this device, to look at only (my-bookings.ts). */
const NUMBER_COOKIE = "cfy_number";

const KEPT = { path: "/", httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 60 * 60 * 24 * 400 } as const;

export async function readNumber(): Promise<string | null> {
  return readSignedNumber((await cookies()).get(NUMBER_COOKIE)?.value);
}

/** Null when the number typed is not a customer's, and on "Remove your details". */
export async function keepNumber(phone: string | null): Promise<void> {
  const jar = await cookies();
  if (phone) jar.set(NUMBER_COOKIE, signNumber(phone), KEPT);
  else jar.delete(NUMBER_COOKIE);
}

export async function readMine(): Promise<MineEntry[]> {
  return parseMine((await cookies()).get(MINE_COOKIE)?.value);
}

async function write(name: string, list: MineEntry[]): Promise<void> {
  const jar = await cookies();
  if (!list.length) return void jar.delete(name);
  jar.set(name, serializeMine(list), KEPT);
}

/** Remembers a booking on this phone (newest first). Only server actions and route handlers may call this. */
export async function rememberMine(code: string, bookingId: string): Promise<void> {
  const entry = { code, k: bookingToken(bookingId) };
  await write(MINE_COOKIE, mergeMine([entry], await readMine()));
}

/** "Remove your details": the bookings are no longer listed on this device. */
export async function putMineAway(): Promise<void> {
  const away = parseMine((await cookies()).get(AWAY_COOKIE)?.value);
  await write(AWAY_COOKIE, mergeMine(await readMine(), away));
  await write(MINE_COOKIE, []);
}

/**
 * The same number entered again on the same device (owner, 24 Dec 2026): its bookings can be
 * opened again. Only bookings of that number whose key this device already held; a number alone, on
 * any other device, lists them to look at only.
 */
export async function bringMineBack(phone: string): Promise<void> {
  const away = parseMine((await cookies()).get(AWAY_COOKIE)?.value);
  if (!away.length) return;
  const { data } = await createAdminClient()
    .from("bookings")
    .select("code, access_token_hash, customers!inner (phone)")
    .in("code", away.map((e) => e.code))
    .eq("customers.phone", phone);
  const theirs = away.filter((e) => (data ?? []).some((b) => b.code === e.code && tokenMatches(e.k, b.access_token_hash)));
  if (!theirs.length) return;
  await write(MINE_COOKIE, mergeMine(await readMine(), theirs));
  await write(AWAY_COOKIE, away.filter((e) => !theirs.includes(e)));
}

/** Is this the customer's own device? True when it holds the key of a booking that shows it (own-device.ts). */
export async function isOwnDevice(customerId: string): Promise<boolean> {
  const mine = await readMine();
  if (!mine.length) return false;
  const { data } = await createAdminClient()
    .from("bookings")
    .select("code, status, created_at, access_token_hash, customers!inner (created_at)")
    .eq("customer_id", customerId)
    .in("code", mine.map((e) => e.code));
  return (data ?? []).some((b) => {
    const since = one(b.customers)?.created_at as string | undefined;
    return since && tokenMatches(mine.find((e) => e.code === b.code)?.k, b.access_token_hash) && provesOwner({ status: b.status as BookingStatus, createdAt: b.created_at }, since);
  });
}

/** The saved link key for this booking on this phone, if any. */
export async function mineKey(code: string): Promise<string | null> {
  return (await readMine()).find((e) => e.code === code)?.k ?? null;
}
