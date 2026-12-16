import { CircleAlert, CircleCheck, Clock, Info } from "lucide-react";
import { cn } from "@/lib/cn";

type Tone = "success" | "danger" | "info" | "neutral";

const tones: Record<Tone, { cls: string; Icon: typeof Info }> = {
  success: { cls: "border-success/30 bg-success-tint text-success", Icon: CircleCheck },
  danger: { cls: "border-danger/30 bg-danger-tint text-danger", Icon: CircleAlert },
  info: { cls: "border-info/30 bg-info-tint text-info", Icon: Info },
  neutral: { cls: "border-line bg-off-white text-ink", Icon: Clock },
};

/** Status always has an icon and a word, never colour alone. */
export function StatusLabel({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  const { cls, Icon } = tones[tone];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-card border px-2 py-1 text-sm font-semibold", cls, className)}>
      <Icon aria-hidden className="size-4 shrink-0" />
      {children}
    </span>
  );
}
