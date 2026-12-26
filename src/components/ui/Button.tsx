import Link from "next/link";
import { cn } from "@/lib/cn";
import { LensSpinner } from "./LensSpinner";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "on-dark";
type Size = "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-card font-semibold transition-colors select-none " +
  "disabled:cursor-not-allowed aria-disabled:cursor-not-allowed touch-manipulation";

const variants: Record<Variant, string> = {
  // The one solid magenta button per view, and Save in a small form opened inside a page.
  primary:
    "bg-magenta text-white hover:bg-magenta-dark active:bg-magenta-dark disabled:bg-line disabled:text-muted aria-disabled:bg-line aria-disabled:text-muted",
  secondary:
    "border border-ink bg-surface text-ink hover:bg-hover active:bg-line disabled:border-line disabled:text-muted",
  // Delete and cancel: outlined in danger, never magenta.
  danger: "border border-danger bg-surface text-danger hover:bg-danger-tint active:bg-danger-tint-strong disabled:opacity-50",
  ghost: "text-ink underline-offset-4 hover:underline disabled:text-muted",
  "on-dark": "border border-white/70 text-white hover:bg-white/10 active:bg-white/20",
};

const sizes: Record<Size, string> = {
  md: "min-h-11 px-4 text-base", // 44px
  lg: "min-h-13 px-6 text-base w-full", // 52px, full width: the main action
};

/** The button look for what can't be a Button or ButtonLink (a new-tab link, a photo picker's label). Never style a button by hand. */
export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  loadingLabel?: string;
};

export function Button({
  variant = "primary",
  size = "md",
  loading,
  loadingLabel,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, className)}
      disabled={disabled}
      aria-busy={loading || undefined}
      {...props}
      onClick={loading ? (e) => e.preventDefault() : props.onClick}
    >
      {loading ? <LensSpinner size={20} label={loadingLabel} /> : null}
      <span className={cn("inline-flex items-center justify-center gap-2", loading && "sr-only")}>{children}</span>
    </button>
  );
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  ...props
}: React.ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}
