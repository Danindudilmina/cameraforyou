"use client";

import { cn } from "@/lib/cn";

/** The one on/off switch. Put it in a <label> with the words. */
export function Switch({ on, disabled, onChange }: { on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <>
      <input type="checkbox" role="switch" aria-checked={on} checked={on} disabled={disabled} onChange={(e) => onChange(e.currentTarget.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className={cn(
          "relative h-7 w-12 shrink-0 rounded-full border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-magenta",
          on ? "border-magenta-dark bg-magenta-dark" : "border-muted bg-off-white",
          "peer-disabled:opacity-60",
        )}
      >
        <span className={cn("absolute top-0.5 size-5.5 rounded-full shadow-sm transition-transform motion-reduce:transition-none", on ? "translate-x-5.5 bg-white" : "translate-x-0.5 bg-muted")} />
      </span>
    </>
  );
}
