import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

/** A box that opens when tapped, always with an arrow so it does not look like an empty box. */
export function FoldBox({ title, note, className, children, ...props }: Omit<React.ComponentProps<"details">, "title"> & { title: React.ReactNode; note?: React.ReactNode }) {
  return (
    <details className={cn("group/fold rounded-card border border-line bg-surface", className)} {...props}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 font-semibold [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-col">
          {title}
          {note && <span className="text-sm font-normal text-muted">{note}</span>}
        </span>
        <ChevronDown aria-hidden className="size-5 shrink-0 text-muted transition-transform group-open/fold:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="border-t border-line p-4">{children}</div>
    </details>
  );
}
