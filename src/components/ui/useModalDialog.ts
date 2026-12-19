"use client";

import { useEffect, useRef } from "react";

/**
 * Opens and closes a native <dialog> as a modal, and makes the phone's back button close it
 * (instead of leaving the page) by adding one history entry while it is open.
 *
 * Note: if an action inside the dialog navigates to another page, close the dialog first
 * and navigate after it has closed: use afterDialogClosed. Navigating at the same moment lets the
 * dialog's own history.back() undo the navigation (this is why Filters and Sort did nothing).
 */
// Open dialogs, newest last. A sheet can open on top of another (a date picker inside a form):
// the back button, or a sheet closing itself, must only affect the top one.
type Entry = { pushed: boolean; close: () => void };
const stack: Entry[] = [];
/** Steps back we made ourselves (a sheet closing); their popstate must not close another sheet. */
let ownBacks = 0;
let listening = false;
function onPop() {
  if (ownBacks > 0) {
    ownBacks--;
    return;
  }
  // Back button: close the top sheet only. Its history entry is already gone.
  const top = stack.pop();
  if (top) {
    top.pushed = false;
    top.close();
  }
}
function release(entry: Entry) {
  const i = stack.indexOf(entry);
  if (i >= 0) stack.splice(i, 1);
  if (entry.pushed) {
    entry.pushed = false;
    ownBacks++;
    window.history.back();
  }
}

export function useModalDialog(
  ref: React.RefObject<HTMLDialogElement | null>,
  open: boolean,
  onClose: () => void,
  initialFocus?: React.RefObject<HTMLElement | null>,
) {
  const entry = useRef<Entry | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!listening) {
      listening = true;
      window.addEventListener("popstate", onPop);
    }
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      initialFocus?.current?.focus({ preventScroll: true });
      window.history.pushState({ ...window.history.state, cfyDialog: true }, "");
      entry.current = { pushed: true, close: () => onCloseRef.current() };
      stack.push(entry.current);
    } else if (!open && dialog.open) {
      dialog.close();
      if (entry.current) release(entry.current);
      entry.current = null;
    }
  }, [open, ref, initialFocus]);

  // Unmounting while open: remove our history entry. Wait one tick first: in development React
  // unmounts and remounts every component once, and the dialog must survive that.
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      setTimeout(() => {
        if (!alive.current && entry.current) {
          release(entry.current);
          entry.current = null;
        }
      }, 0);
    };
  }, []);
}

/**
 * Runs `fn` once an open dialog has removed its history entry (call it in the same click that
 * closes the dialog). If no dialog entry is there, runs it straight away.
 */
export function afterDialogClosed(fn: () => void) {
  if (typeof window === "undefined" || !(window.history.state as { cfyDialog?: boolean } | null)?.cfyDialog) return fn();
  let done = false;
  const run = () => {
    if (done) return;
    done = true;
    window.removeEventListener("popstate", run);
    fn();
  };
  window.addEventListener("popstate", run);
  // Safety net in case the browser never reports the step back.
  setTimeout(run, 800);
}
