import "server-only";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { mergeMine, parseMine, serializeMine, type MineEntry } from "./mine-list";
import { bookingToken, tokenMatches } from "./token";

/*
 * Bookings made on this phone. A private (httpOnly) cookie keeps each booking's code with its link
 * key, so the Booking tab can list them and the checkout steps know the booking is this person's.
 * Keys are checked against the booking every time; a copied code alone opens nothing.
 */
const MINE_COOKIE = "cfy_mine";
/** Put aside by "Remove your details": never listed or used, until the same number is entered here again. */
const AWAY_COOKIE = "cfy_away";

export async function readMine(): Promise<MineEntry[]> {
  return parseMine((await cookies()).get(MINE_COOKIE)?.value);
}

async function write(name: string, list: MineEntry[]): Promise<void> {
  const jar = await cookies();
  if (!list.length) return void jar.delete(name);
  jar.set(name, serializeMine(list), {
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 400,
  });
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
 * The same number entered again on the same device (owner, 24 Dec 2026): its bookings are listed
 * again. Only bookings of that number whose key this device already held; a number alone, on any
 * other device, brings back nothing.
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

/** The saved link key for this booking on this phone, if any. */
export async function mineKey(code: string): Promise<string | null> {
  return (await readMine()).find((e) => e.code === code)?.k ?? null;
}
