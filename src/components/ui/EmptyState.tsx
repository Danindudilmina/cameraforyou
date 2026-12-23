import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

/** Nothing to show yet: an icon, one sentence, and one button below. The same on every empty page. */
export function EmptyState({ Icon, text, children, className }: { Icon: LucideIcon; text: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-4 rounded-card border border-line bg-surface px-4 py-10 text-center", className)}>
      <Icon aria-hidden className="size-8 text-muted" />
      <p className="max-w-md">{text}</p>
      {children}
    </div>
  );
}
