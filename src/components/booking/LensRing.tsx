"use client";

import { cn } from "@/lib/cn";

/*
 * The lens ring from the logo (magenta rim, thick black ring, magenta centre).
 * It means only "this is your choice". Do not use it as decoration.
 */

type Step = { key: string; label: string };

/** Booking progress: small lenses that fill with magenta when done. */
export function ProgressLenses({
  steps,
  current,
  labels,
}: {
  steps: Step[];
  /** Index of the current step (0-based). */
  current: number;
  labels: { nav: string; done: string; current: string; stepOf: string };
}) {
  return (
    <nav aria-label={labels.nav}>
      <p className="sr-only">{labels.stepOf}</p>
      <ol className="flex items-start gap-1">
        {steps.map((s, i) => {
          const state = i < current ? "done" : i === current ? "current" : "todo";
          return (
            <li key={s.key} className="flex flex-1 flex-col items-center gap-1.5 text-center" aria-current={state === "current" ? "step" : undefined}>
              <span className="relative flex items-center">
                <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
                  <circle cx="12" cy="12" r="11" fill={state === "todo" ? "var(--color-surface)" : "#BF3C7E"} stroke={state === "todo" ? "var(--color-line)" : "none"} strokeWidth="2" />
                  <circle cx="12" cy="12" r="8" fill={state === "todo" ? "var(--color-surface)" : "#000000"} stroke={state === "todo" ? "var(--color-muted)" : "none"} strokeWidth="2" />
                  <circle
                    cx="12"
                    cy="12"
                    r="5"
                    fill="#BF3C7E"
                    className={cn("origin-center transition-transform duration-200", state === "done" ? "scale-100" : "scale-0")}
                  />
                </svg>
              </span>
              <span className={cn("text-xs leading-tight", state === "current" ? "font-semibold text-ink" : "text-muted")}>
                {s.label}
                {state === "done" && <span className="sr-only"> ({labels.done})</span>}
                {state === "current" && <span className="sr-only"> ({labels.current})</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Shoot type: choosing one closes a magenta ring around its round picture (about 180ms). */
export function ShootTypeChoice({
  label,
  selected,
  onToggle,
  icon,
}: {
  label: string;
  selected: boolean;
  onToggle: () => void;
  icon: React.ReactNode;
}) {
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onToggle}
      className="flex w-20 shrink-0 flex-col items-center gap-2 rounded-card py-1 text-sm font-medium"
    >
      <span className="relative flex size-18 items-center justify-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-off-white text-ink ring-1 ring-line">{icon}</span>
        <svg viewBox="0 0 72 72" className="pointer-events-none absolute inset-0 -rotate-90" aria-hidden>
          <circle
            cx="36"
            cy="36"
            r={r}
            fill="none"
            stroke="#BF3C7E"
            strokeWidth="3"
            strokeDasharray={c}
            strokeDashoffset={selected ? 0 : c}
            className="transition-[stroke-dashoffset] duration-[180ms] ease-out"
          />
        </svg>
      </span>
      <span className={cn("leading-tight", selected && "text-magenta")}>{label}</span>
    </button>
  );
}

/** Booking confirmed: the ring closes like a lens focusing, and the tick appears where "you" sits in the logo. */
export function ConfirmedLens({ size = 96, play = true }: { size?: number; play?: boolean }) {
  return (
    <svg viewBox="0 0 96 96" width={size} height={size} aria-hidden className={cn(play && "cfy-confirm")}>
      <circle cx="48" cy="48" r="46" fill="#BF3C7E" />
      <circle className="cfy-confirm-ring" cx="48" cy="48" r="34" fill="none" stroke="#000000" strokeWidth="13" />
      <circle cx="48" cy="48" r="27" fill="#BF3C7E" />
      <path className="cfy-confirm-tick" d="M36 49 l8 8 l16 -18" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
