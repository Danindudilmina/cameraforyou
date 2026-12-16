"use client";

import { useEffect, useRef } from "react";

/**
 * Opens and closes a native <dialog> as a modal, and makes the phone's back button close it
 * (instead of leaving the page) by adding one history entry while it is open.
 *
 * Note: if an action inside the dialog navigates to another page, close the dialog first
 * and navigate after it has closed.
 */
export function useModalDialog(
  ref: React.RefObject<HTMLDialogElement | null>,
  open: boolean,
  onClose: () => void,
  initialFocus?: React.RefObject<HTMLElement | null>,
) {
  const pushedHistory = useRef(false);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      initialFocus?.current?.focus({ preventScroll: true });
      window.history.pushState({ ...window.history.state, cfyDialog: true }, "");
      pushedHistory.current = true;
    } else if (!open && dialog.open) {
      dialog.close();
      if (pushedHistory.current) {
        pushedHistory.current = false;
        window.history.back();
      }
    }
  }, [open, ref, initialFocus]);

  useEffect(() => {
    if (!open) return;
    const onPop = () => {
      // Back button pressed: the extra history entry is already gone.
      pushedHistory.current = false;
      onCloseRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open]);

  // Unmounting while open: remove our history entry. Wait one tick first: in development React
  // unmounts and remounts every component once, and the dialog must survive that.
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      setTimeout(() => {
        if (!alive.current && pushedHistory.current) {
          pushedHistory.current = false;
          window.history.back();
        }
      }, 0);
    };
  }, []);
}
