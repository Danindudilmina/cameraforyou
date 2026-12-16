import "server-only";
import { cookies } from "next/headers";
import { bookingToken } from "./token";

/*
 * Bookings made on this phone. A private (httpOnly) cookie keeps each booking's code with its link
 * key, so the Account tab can list them and the checkout steps know the booking is this person's.
 * Keys are checked against the booking every time; a copied code alone opens nothing.
 */
export const MINE_COOKIE = "cfy_mine";
const MAX = 30;

export type MineEntry = { code: string; k: string };

export async function readMine(): Promise<MineEntry[]> {
  const raw = (await cookies()).get(MINE_COOKIE)?.value ?? "";
  return raw
    .split(".")
    .map((s) => s.split("~"))
    .filter(([code, k]) => /^CFY-[A-Z2-9]{4,6}$/.test(code ?? "") && /^[A-Za-z0-9_-]{20,100}$/.test(k ?? ""))
    .map(([code, k]) => ({ code, k }));
}

/** Remembers a booking on this phone (newest first). Only server actions and route handlers may call this. */
export async function rememberMine(code: string, bookingId: string): Promise<void> {
  const list = [{ code, k: bookingToken(bookingId) }, ...(await readMine()).filter((e) => e.code !== code)].slice(0, MAX);
  (await cookies()).set(MINE_COOKIE, list.map((e) => `${e.code}~${e.k}`).join("."), {
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 400,
  });
}

/** The saved link key for this booking on this phone, if any. */
export async function mineKey(code: string): Promise<string | null> {
  return (await readMine()).find((e) => e.code === code)?.k ?? null;
}
