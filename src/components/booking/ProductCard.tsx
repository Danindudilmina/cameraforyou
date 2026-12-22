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
  /** Responsive photo (several widths) */
  image?: { src: string; srcSet: string; width: number; height: number } | null;
  /** Load the photo straight away (cards visible on first screen) */
  priority?: boolean;
  availability: CardAvailability;
  labels: {
    perDay: string;
    chooseDates: string;
    forDays: string; // already filled, e.g. "for 2 days"
    notFree: string;
    demo?: string;
  };
  isDemo?: boolean;
  /** A button under the card's link, for example Select in the gear list. */
  action?: React.ReactNode;
};

/** Whole card is one link (with `action`: everything above the button). Hover or keyboard focus: 2px magenta outline (not a ring). */
export function ProductCard({ href, name, summary, pricePerDay, imageUrl, image, priority, availability, labels, isDemo, action }: ProductCardProps) {
  const card = (
    <Link
      href={href}
      className={cn(
        "group flex w-full min-w-0 flex-col overflow-hidden bg-surface text-ink",
        // With a button below, the outline goes round the whole card (the wrapper), not just this part.
        action ? "flex-1 rounded-t-card outline-none" : "rounded-card border border-line outline-2 outline-offset-0 outline-transparent hover:outline-magenta focus-visible:outline-magenta",
      )}
    >
      <div className="relative aspect-[4/3] bg-off-white">
        {image ? (
          // Photos are stored at 480, 960 and 1600px wide (WebP), so the browser picks the right one.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image.src}
            srcSet={image.srcSet}
            sizes="(min-width: 1024px) 280px, (min-width: 640px) 33vw, 50vw"
            width={image.width}
            height={image.height}
            alt=""
            // Out of the flow, so a square or tall photo never stretches the 4:3 frame. White behind it, so a dark see-through photo shows in dark mode too.
            className="absolute inset-0 h-full w-full bg-white object-contain"
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : undefined}
            decoding="async"
          />
        ) : imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt="" className="absolute inset-0 h-full w-full bg-white object-contain" loading="lazy" />
        ) : (
          <div aria-hidden className="flex h-full items-center justify-center p-3 text-center text-sm font-medium text-muted">{name}</div>
        )}
        {isDemo && labels.demo && (
          <span className="absolute top-2 left-2 rounded bg-ink px-1.5 py-0.5 text-xs font-bold tracking-wide text-surface">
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
  if (!action) return card;
  return (
    <div className="flex w-full min-w-0 flex-col rounded-card border border-line bg-surface outline-2 outline-offset-0 outline-transparent hover:outline-magenta has-[a:focus-visible]:outline-magenta has-[[aria-pressed=true]]:border-ink">
      {card}
      <div className="p-2 pt-0">{action}</div>
    </div>
  );
}
