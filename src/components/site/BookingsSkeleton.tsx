import { getMessages } from "@/i18n";
import { cn } from "@/lib/cn";

const Bar = ({ className }: { className: string }) => <span className={cn("block rounded bg-line", className)} />;

/** Booking tab while it loads: the same frame, heading and rows as the real list (MyBookings), so nothing jumps. */
export function BookingsSkeleton() {
  return (
    <div role="status" className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-4 pb-10 sm:px-6 min-[768px]:max-w-content md:gap-6 md:pt-8">
      <span className="sr-only">{getMessages().common.loading}</span>
      <div aria-hidden className="flex min-h-12 animate-pulse items-center justify-between gap-4 motion-reduce:animate-none">
        <Bar className="h-8 w-52" />
        <Bar className="hidden h-12 w-40 rounded-card min-[768px]:block" />
      </div>
      <ul aria-hidden className="animate-pulse divide-y divide-line overflow-hidden rounded-card border border-line bg-surface motion-reduce:animate-none">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex items-end justify-between gap-4 px-3 py-3 min-[768px]:items-center min-[768px]:px-4">
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <Bar className="h-6 w-24" />
              <Bar className="h-5 w-3/5 max-w-64" />
              <Bar className="h-4 w-4/5 max-w-72" />
              <Bar className="h-4 w-24" />
            </span>
            <Bar className="h-5 w-28 shrink-0" />
          </li>
        ))}
      </ul>
    </div>
  );
}
