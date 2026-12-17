import { Star } from "lucide-react";
import { cn } from "@/lib/cn";

/** Read-only stars, with the number for screen readers. */
export function Stars({ rating, label, className }: { rating: number; label: string; className?: string }) {
  return (
    <span role="img" aria-label={label} className={cn("flex gap-0.5", className)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden className={cn("size-4", n <= rating ? "fill-ink text-ink" : "text-line")} strokeWidth={1.75} />
      ))}
    </span>
  );
}
