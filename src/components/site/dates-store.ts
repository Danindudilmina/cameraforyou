"use client";

import { useSyncExternalStore } from "react";
import { DATES_COOKIE, parseDates, serializeDates, type ChosenDates } from "@/lib/catalogue/dates";

/*
 * The customer's chosen dates live in a cookie, so the server can show availability and prices for
 * them on every page. The browser keeps its own copy in step here. The server checks the cookie
 * against Settings every time it reads it, so nothing here is trusted.
 */

const listeners = new Set<() => void>();

function readRaw(): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${DATES_COOKIE}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Raw cookie value (stable string, so React can compare snapshots). Null while rendering on the server. */
export function useChosenDatesRaw(): string | null {
  return useSyncExternalStore(subscribe, readRaw, () => null);
}

export function useChosenDates(): ChosenDates | null {
  return parseDates(useChosenDatesRaw());
}

export function writeChosenDates(d: ChosenDates | null) {
  const secure = location.protocol === "https:" ? "; secure" : "";
  document.cookie = d
    ? `${DATES_COOKIE}=${encodeURIComponent(serializeDates(d))}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax${secure}`
    : `${DATES_COOKIE}=; path=/; max-age=0; samesite=lax${secure}`;
  listeners.forEach((l) => l());
}
