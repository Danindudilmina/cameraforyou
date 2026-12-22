"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";

/*
 * One bar at the bottom at a time: the bottom menu steps aside only while a page's own action bar
 * is really on screen, so a page without one (an empty booking, a page not found) keeps the menu.
 */
let bars = 0;
let noBar = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
const state = () => (bars > 0 ? "bar" : noBar > 0 ? "none" : "unknown");

export function useActionBarState(): "bar" | "none" | "unknown" {
  return useSyncExternalStore(subscribe, state, () => "unknown");
}

/** Called by ActionBar while it is shown. */
export function useRegisterActionBar() {
  useLayoutEffect(() => {
    bars += 1;
    tell();
    return () => {
      bars -= 1;
      tell();
    };
  }, []);
}

/** For a page whose address normally has an action bar but that has none this time (not found). */
export function KeepBottomNav() {
  useLayoutEffect(() => {
    noBar += 1;
    tell();
    return () => {
      noBar -= 1;
      tell();
    };
  }, []);
  return null;
}
