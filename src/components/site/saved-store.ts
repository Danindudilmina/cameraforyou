"use client";

import { useSyncExternalStore } from "react";
import { putAside, takeBack } from "@/lib/saved-away";

/*
 * Saved gear is kept on this device (no account needed). Phase 3 adds accounts; saved items
 * can then follow the customer to other devices.
 */
const KEY = "cfy_saved";
const AWAY = "cfy_saved_away";
const listeners = new Set<() => void>();
const EMPTY = "[]";

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function parse(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 200) : [];
  } catch {
    return [];
  }
}

/** Saved product ids, newest first. Empty while rendering on the server. */
export function useSaved(): string[] {
  return parse(useSyncExternalStore(subscribe, read, () => EMPTY));
}

/** Clears the list. With a tag (the person's number was known) it is put aside for them. */
export function clearSaved(tag: string | null) {
  try {
    const list = parse(read());
    if (tag && list.length) localStorage.setItem(AWAY, putAside(localStorage.getItem(AWAY), tag, list));
    localStorage.removeItem(KEY);
  } catch {}
  listeners.forEach((l) => l());
}

/** The same number entered again on this device: their saved gear is back. */
export function bringSavedBack(tag: string) {
  try {
    const back = takeBack(localStorage.getItem(AWAY), tag, parse(read()));
    if (!back) return;
    localStorage.setItem(KEY, JSON.stringify(back.saved));
    localStorage.setItem(AWAY, back.away);
  } catch {
    return;
  }
  listeners.forEach((l) => l());
}

export function setSaved(id: string, saved: boolean) {
  const list = parse(read()).filter((x) => x !== id);
  if (saved) list.unshift(id);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Private browsing with storage blocked: nothing to do.
  }
  listeners.forEach((l) => l());
}
