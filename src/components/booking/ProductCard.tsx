import Link from "next/link";
import { cn } from "@/lib/cn";
import { formatRs } from "@/lib/format";

export type CardAvailability =
  | { kind: "no-dates" }
  | { kind: "available"; total: number; daysLabel: string }
  | { kind: "unavailable"; nextFreeLabel: string };

export type ProductCardProps = {
  href: string;
  name: string;
  /** One useful line, e.g. "Full frame, Sony E mount". */
  summary: string;
  pricePerDay: number;
  imageUrl?: string | null;
  availability: CardAvailability;
  labels: {
    perDay: string;
    chooseDates: string;
    forDays: string; // already filled, e.g. "for 2 days"
    notFree: string;
    demo?: string;
  };
  isDemo?: boolean;
};

/** Whole card is one link. Hover or keyboard focus: 2px magenta outline (not a ring). */
export function ProductCard({ href, name, summary, pricePerDay, imageUrl, availability, labels, isDemo }: ProductCardProps) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex flex-col overflow-hidden rounded-card border border-line bg-surface text-ink",
        "outline-2 outline-offset-0 outline-transparent hover:outline-magenta focus-visible:outline-magenta",
      )}
    >
      <div className="relative aspect-[4/3] bg-off-white">
        {imageUrl ? (
          // Real photos arrive in Phase 2 with next/image sizing.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt="" className="h-full w-full object-contain" loading="lazy" />
        ) : (
          <div aria-hidden className="flex h-full items-center justify-center p-3 text-center text-sm font-medium text-muted">{name}</div>
        )}
        {isDemo && labels.demo && (
          <span className="absolute top-2 left-2 rounded bg-ink px-1.5 py-0.5 text-xs font-bold tracking-wide text-white">
            {labels.demo}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="font-sans text-base leading-snug font-semibold [font-stretch:100%]">{name}</h3>
        <p className="text-sm text-muted">{summary}</p>
        <p className="mt-1 tabular">
          <span className="font-semibold">{formatRs(pricePerDay)}</span> <span className="text-sm text-muted">{labels.perDay}</span>
        </p>
        <div className="mt-auto pt-1 text-sm">
          {availability.kind === "no-dates" && <p className="text-muted">{labels.chooseDates}</p>}
          {availability.kind === "available" && (
            <p className="tabular">
              <span className="font-semibold">{formatRs(availability.total)}</span>{" "}
              <span className="text-muted">{labels.forDays}</span>
            </p>
          )}
          {availability.kind === "unavailable" && (
            <p>
              <span className="font-semibold">{labels.notFree}</span>
              <br />
              <span className="text-muted">{availability.nextFreeLabel}</span>
            </p>
          )}
        </div>
      </div>
    </Link>
  );
}
