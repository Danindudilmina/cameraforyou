import { getMessages } from "@/i18n";
import { cn } from "@/lib/cn";

const Bar = ({ className }: { className: string }) => <span className={cn("block rounded bg-line", className)} />;

/** Any admin page while it loads: shown the moment something is tapped, so nobody taps twice. */
export function AdminLoading() {
  return (
    <div role="status" className="flex flex-col gap-4 md:gap-6">
      <span className="sr-only">{getMessages().common.loading}</span>
      <div aria-hidden className="flex animate-pulse flex-col gap-4 motion-reduce:animate-none md:gap-6">
        <Bar className="h-8 w-52 max-w-full" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
            <Bar className="h-5 w-32" />
            <Bar className="h-5 w-3/5 max-w-72" />
            <Bar className="h-4 w-4/5 max-w-96" />
          </div>
        ))}
      </div>
    </div>
  );
}
