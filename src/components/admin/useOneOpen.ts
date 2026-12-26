"use client";

import { useCallback, useEffect, useId, useSyncExternalStore } from "react";

// The one box that is open on this page right now, by the id of its component.
let current: string | null = null;
// Opened while another was open: that one closes, the page gets shorter, and the new box may slide off the screen.
let moved = false;
const listeners = new Set<() => void>();
const put = (id: string | null) => {
  current = id;
  for (const l of [...listeners]) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/**
 * Open or closed for a small form that opens inside a page. Opening one closes the other, so there is
 * never more than one magenta Save button among them (owner, 26 Dec 2026). Give `box` to the open form as its
 * ref: it is brought back into view when the other one closing moved it.
 */
export function useOneOpen(): [boolean, (open: boolean) => void, (el: HTMLElement | null) => void] {
  const id = useId();
  const open = useSyncExternalStore(subscribe, () => current === id, () => false);
  const setOpen = useCallback((o: boolean) => {
    if (o) {
      moved = current !== null && current !== id;
      put(id);
    } else if (current === id) put(null);
  }, [id]);
  useEffect(() => () => {
    if (current === id) put(null);
  }, [id]);
  const box = useCallback((el: HTMLElement | null) => {
    if (!el || !moved) return;
    moved = false;
    el.scrollIntoView({ block: "nearest" });
  }, []);
  return [open, setOpen, box];
}
