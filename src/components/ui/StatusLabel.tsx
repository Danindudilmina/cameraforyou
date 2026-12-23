import { CircleAlert, CircleCheck, CircleMinus, Clock, Info, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Tone } from "@/lib/booking/status-look";


const tones: Record<Tone, { cls: string; Icon: typeof Info }> = {
  success: { cls: "border-success/30 bg-success-tint text-success", Icon: CircleCheck },
  warning: { cls: "border-warning/30 bg-warning-tint text-warning", Icon: Clock },
  danger: { cls: "border-danger/30 bg-danger-tint text-danger", Icon: CircleAlert },
  info: { cls: "border-info/30 bg-info-tint text-info", Icon: Info },
  neutral: { cls: "border-line bg-off-white text-ink", Icon: CircleMinus },
};

/** Status always has an icon and a word, never colour alone. "tag" is the small size that sits in a line of text. */
export function StatusLabel({ tone, Icon: own, size = "label", children, className }: { tone: Tone; Icon?: LucideIcon; size?: "label" | "tag"; children: React.ReactNode; className?: string }) {
  const { cls, Icon: usual } = tones[tone];
  const Icon = own ?? usual;
  return (
    <span className={cn("inline-flex items-center font-semibold", size === "tag" ? "gap-1 rounded px-1.5 text-xs" : "gap-1.5 rounded-card border px-2 py-1 text-sm", cls, className)}>
      <Icon aria-hidden className={size === "tag" ? "size-3 shrink-0" : "size-4 shrink-0"} />
      {children}
    </span>
  );
}
