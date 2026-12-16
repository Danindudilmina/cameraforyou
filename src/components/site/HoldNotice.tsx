import { Clock } from "lucide-react";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { formatTime } from "@/lib/format";
import { ButtonLink } from "@/components/ui/Button";

/** "Your gear is held until 2:35 pm", or the expired message with a way to start again. */
export function HoldNotice({ until, expired }: { until: string | null; expired: boolean }) {
  const t = getMessages().checkout;
  if (expired) {
    return (
      <div className="flex flex-col gap-3 rounded-card border border-danger p-4">
        <p className="font-medium text-danger">{t.holdExpired}</p>
        <ButtonLink href="/cart" variant="secondary" className="sm:w-auto">
          {t.startAgain}
        </ButtonLink>
      </div>
    );
  }
  if (!until) return null;
  return (
    <p className="flex items-center gap-2 text-sm text-muted">
      <Clock aria-hidden className="size-4 shrink-0" />
      {fill(t.holdingUntil, { time: formatTime(new Date(until)) })}
    </p>
  );
}
