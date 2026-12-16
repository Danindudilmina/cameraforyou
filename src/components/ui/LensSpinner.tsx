import { cn } from "@/lib/cn";

/**
 * Loading indicator: the logo's lens ring, turning.
 * With reduced motion it stays still (the global CSS stops the animation).
 */
export function LensSpinner({ size = 24, label, className }: { size?: number; label?: string; className?: string }) {
  return (
    <span
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("inline-flex shrink-0", className)}
    >
      <svg viewBox="0 0 24 24" width={size} height={size} className="animate-spin [animation-duration:900ms]">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="4" />
        <circle
          cx="12"
          cy="12"
          r="9"
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray="20 100"
        />
      </svg>
    </span>
  );
}
