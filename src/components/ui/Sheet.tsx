"use client";

import { useCallback, useEffect, useId, useRef } from "react";
import { useModalDialog } from "./useModalDialog";
import { X } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { cn } from "@/lib/cn";

type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  /** Fixed action at the bottom of the sheet, e.g. "Use these dates". */
  footer?: React.ReactNode;
  /** "tall" = almost full screen (date sheet). */
  height?: "auto" | "tall";
};

/**
 * Bottom sheet on phones, centred panel on desktop.
 * - Handle, title, close button and a fixed action at the bottom.
 * - The phone's back button closes the sheet first and does not leave the page.
 * - Uses the native <dialog>, so focus stays inside and Escape closes it.
 */
export function Sheet({ open, onClose, title, children, footer, height = "auto" }: SheetProps) {
  const t = useMessages();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const bodyRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useModalDialog(ref, open, onClose, bodyRef);

  const requestClose = useCallback(() => onCloseRef.current(), []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onClick={(e) => {
        // Tap on the dark backdrop closes.
        if (e.target === ref.current) requestClose();
      }}
      className={cn(
        // The open sheet is itself a flex column and the content just fills it. Safari (every
        // iPhone browser) gives a dialog no height when its content is "height: 100%", and only
        // the grey backdrop showed (tested in Safari 26.2). "open:flex" keeps a closed dialog hidden.
        "cfy-sheet fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-none flex-col overflow-hidden rounded-t-lg bg-surface p-0 text-ink open:flex",
        "md:inset-0 md:m-auto md:max-w-lg md:rounded-lg",
        height === "tall" ? "h-[92dvh] max-h-[92dvh] md:h-[80dvh]" : "max-h-[85dvh]",
      )}
    >
      <div className="flex min-h-0 flex-auto flex-col">
        <div className="flex justify-center pt-2 md:hidden" aria-hidden>
          <span className="h-1 w-10 rounded-full bg-line" title={t.sheet.handle} />
        </div>
        <div className="flex items-center justify-between gap-2 border-b border-line py-1 pr-1 pl-4">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          <button type="button" onClick={requestClose} className="flex size-11 items-center justify-center rounded-card" aria-label={t.common.close}>
            <X aria-hidden className="size-6" />
          </button>
        </div>
        <div ref={bodyRef} tabIndex={-1} className="min-h-0 flex-auto overflow-y-auto overscroll-contain px-4 py-4 focus:outline-none">
          {children}
        </div>
        {footer && <div className="border-t border-line bg-surface px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </dialog>
  );
}
