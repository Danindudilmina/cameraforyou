import { getMessages } from "@/i18n";
import { fill, plural } from "@/i18n/fill";
import { ProductCard, type CardAvailability } from "@/components/booking/ProductCard";
import { getAvailability, getChosenDates, getPublicSettings, priceFor, type ProductDetail, forChosenPlace } from "@/lib/catalogue/data";
import { sortProducts, type Availability } from "@/lib/catalogue/search";
import { formatDayTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { SelectGear } from "./SelectGear";

export const gridClass = "grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:grid-cols-3 sm:gap-4 md:grid-cols-4";

export function productHref(p: Pick<ProductDetail, "categorySlug" | "slug">) {
  return `/gear/${p.categorySlug}/${p.slug}`;
}

/** Label for when an item is next free, or that it can't be rented at the moment. */
export function nextFreeLabel(a: Availability | undefined): string {
  const t = getMessages();
  return a?.nextFree ? fill(t.product.nextFree, { date: formatDayTime(new Date(a.nextFree)) }) : t.product.noUnits;
}

/**
 * Cards for a list of products, with availability and the total for the customer's dates.
 * Reads the dates cookie and live availability: render inside <Suspense>.
 * Unavailable gear moves to the end with its next free date; it is never hidden.
 */
export async function GearGrid({
  products,
  limit,
  phoneLimit,
  completeRows = false,
  priorityCount = 0,
  keepOrder = false,
  selectable = false,
  className,
}: {
  products: ProductDetail[];
  limit?: number;
  /** Fewer cards on phones ("See all" leads to the rest). */
  phoneLimit?: number;
  /** Wider screens: leave out the cards that would sit alone in a half-empty last row ("See all" leads to them). */
  completeRows?: boolean;
  priorityCount?: number;
  /** Keep the given order (the catalogue already sorted it). */
  keepOrder?: boolean;
  /** A Select button on each card that is free on the chosen dates. */
  selectable?: boolean;
  className?: string;
}) {
  const t = getMessages();
  const [dates, settings] = await Promise.all([getChosenDates(), getPublicSettings()]);
  const availability = dates ? await getAvailability(dates) : null;
  const here = await forChosenPlace(products);
  const ordered = keepOrder ? here : sortProducts(here.map((p) => ({ product: p, score: 1 })), "recommended", availability) as ProductDetail[];
  const shown = limit ? ordered.slice(0, limit) : ordered;

  const full = (cols: number) => (completeRows && shown.length > cols ? Math.floor(shown.length / cols) * cols : shown.length);

  return (
    <ul className={cn(gridClass, className)}>
      {shown.map((p, i) => {
        let card: CardAvailability = { kind: "no-dates" };
        let forDays = "";
        if (dates && availability) {
          const a = availability.get(p.id);
          if (a && a.freeUnits > 0) {
            const price = priceFor(p, dates, settings);
            forDays = fill(t.common.forDays, { days: plural(t.common.days, price.days) });
            card = { kind: "available", total: price.total, daysLabel: forDays };
          } else {
            card = { kind: "unavailable", nextFreeLabel: nextFreeLabel(a) };
          }
        }
        return (
          <li key={p.id} className={cn("flex", phoneLimit !== undefined && i >= phoneLimit && "max-sm:hidden", i >= full(3) && "sm:max-md:hidden", i >= full(4) && "md:hidden")}>
            <ProductCard
              href={productHref(p)}
              name={p.name}
              summary={p.summary ?? ""}
              pricePerDay={p.dailyPrice}
              image={p.images[0] ?? null}
              priority={i < priorityCount}
              availability={card}
              isDemo={p.isDemo}
              action={selectable && card.kind === "available" ? <SelectGear id={p.id} name={p.name} /> : undefined}
              labels={{ perDay: t.common.perDay, forDays, notFree: t.availability.notFree, demo: t.common.demo }}
            />
          </li>
        );
      })}
    </ul>
  );
}

export function GearGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <ul className={gridClass} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="flex flex-col overflow-hidden rounded-card border border-line bg-surface">
          <div className="aspect-[4/3] animate-pulse bg-off-white motion-reduce:animate-none" />
          <div className="flex flex-col gap-2 p-3">
            <div className="h-4 w-3/4 rounded bg-line" />
            <div className="h-3 w-1/2 rounded bg-line" />
            <div className="mt-2 h-4 w-2/3 rounded bg-line" />
            <div className="h-3 w-1/2 rounded bg-line" />
          </div>
        </li>
      ))}
    </ul>
  );
}
