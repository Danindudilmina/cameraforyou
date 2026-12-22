import { Check } from "lucide-react";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import type { BookingView } from "@/lib/booking/service";
import { cn } from "@/lib/cn";
import { formatDayTime } from "@/lib/format";

/**
 * "What's happened" on a booking, the same for customers and staff: a dot on a line for each step,
 * newest step ringed (the lens ring = progress). Reasons are for staff only.
 */
export function EventTimeline({ events, deposit, showReasons = false }: { events: BookingView["events"]; deposit: number; showReasons?: boolean }) {
  const t = getMessages().booking;
  return (
    <ol className="flex flex-col">
      {events.map((e, i) => {
        const last = i === events.length - 1;
        return (
          <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
            {!last && <span aria-hidden className="absolute top-5 bottom-0 left-[9px] w-0.5 bg-line" />}
            <span
              aria-hidden
              className={cn("relative mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full", last ? "border-2 border-magenta bg-surface" : "bg-ink")}
            >
              {last ? <span className="size-2 rounded-full bg-magenta" /> : <Check className="size-3 text-surface" strokeWidth={3} />}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className={cn("font-medium", last && "font-semibold")}>{fill(t.events[e.toStatus] ?? "", { deposit })}</span>
              <span className="text-sm text-muted tabular">
                {formatDayTime(new Date(e.createdAt))}
                {showReasons && e.reason ? ` · ${e.reason}` : ""}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
