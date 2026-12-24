"use client";

import { useSyncExternalStore } from "react";

/** The customer's details, kept on this device only (written by Account and by checkout). */
export const DETAILS_KEY = "cfy_details";
const listeners = new Set<() => void>();

function has(): boolean {
  try {
    const d = JSON.parse(localStorage.getItem(DETAILS_KEY) ?? "null") as Record<string, unknown> | null;
    return Boolean(d && (d.fullName || d.phone || d.email));
  } catch {
    return false;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** True when a name, number or email is saved here. False while rendering on the server. */
export function useHasDetails(): boolean {
  return useSyncExternalStore(subscribe, has, () => false);
}

export function onDetailsChange(cb: () => void) {
  return subscribe(cb);
}

export function detailsChanged() {
  listeners.forEach((l) => l());
}

/** The number saved here, if any. */
export function savedPhone(): string {
  try {
    const d = JSON.parse(localStorage.getItem(DETAILS_KEY) ?? "null") as { phone?: unknown } | null;
    return typeof d?.phone === "string" ? d.phone : "";
  } catch {
    return "";
  }
}

export function clearDetails() {
  try {
    localStorage.removeItem(DETAILS_KEY);
  } catch {}
  detailsChanged();
}
