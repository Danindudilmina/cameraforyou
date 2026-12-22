import type { Notice } from "./notices";

/*
 * Browser only. The newest alert already looked at, on this device only: staff share one login.
 * The bell and the Notifications page tell each other about changes through two window events.
 */
const SEEN_KEY = "cfy_notices_seen";
export const SEEN_EVENT = "cfy-notices-seen";
export const LOADED_EVENT = "cfy-notices-loaded";

export function readSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}

export function saveSeen(at: string) {
  // Never backwards: an older copy of the page must not make read alerts new again.
  const before = readSeen();
  if (before && Date.parse(before) >= Date.parse(at)) return;
  try {
    localStorage.setItem(SEEN_KEY, at);
  } catch {}
  window.dispatchEvent(new CustomEvent<string>(SEEN_EVENT, { detail: at }));
}

/** The bell fetched the list again: an open Notifications page shows it at once. */
export function sendLoaded(list: Notice[]) {
  window.dispatchEvent(new CustomEvent<Notice[]>(LOADED_EVENT, { detail: list }));
}
