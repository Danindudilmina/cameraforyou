import { Suspense } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { getMessages } from "@/i18n";
import { fill, plural } from "@/i18n/fill";
import { whatsappLink } from "@/config/business";
import { cn } from "@/lib/cn";
import { ChangePlaceButton } from "./ChangePlaceButton";
import { getAvailability, getCatalogue, getChosenDates, getChosenPlace, forChosenPlace } from "@/lib/catalogue/data";
import { applyFilters, filtersToSearch, parseFilters, sortProducts } from "@/lib/catalogue/search";
import { inputClass } from "@/components/ui/styles";
import { ButtonLink } from "@/components/ui/Button";
import { DateBar } from "./DateBar";
import { CatalogueButtons, CatalogueSidebar, CatalogueSortSelect, type Facets } from "./CatalogueControls";
import { GearGrid, GearGridSkeleton } from "./GearGrid";
import { logSearch } from "@/lib/search-log";
import { serializeCart } from "@/lib/booking/cart";
import { getCartLines, quoteCart } from "@/lib/booking/quote";
import { formatRs } from "@/lib/format";
import { SelectionBar } from "./SelectGear";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PAGE = 12;

/** Catalogue for all gear (category = null) or one category. */
export async function CatalogueView({ category, searchParams }: { category: string | null; searchParams: SearchParams }) {
  const t = getMessages();
  const catalogue = await getCatalogue();
  const current = category ? catalogue.categories.find((c) => c.slug === category) : null;

  return (
    <>
      <DateBar />
      <div className="mx-auto flex max-w-content flex-col gap-3 px-4 pt-4 pb-10 sm:px-6 md:gap-4 md:pt-8">
        <h1 className="text-2xl font-bold md:text-4xl">{current?.name ?? t.catalogue.allGear}</h1>
        <nav aria-label={t.catalogue.title}>
          <ul className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            {[{ slug: null as string | null, name: t.catalogue.all }, ...catalogue.categories].map((c) => {
              const active = c.slug === category;
              return (
                <li key={c.slug ?? "all"} className="shrink-0">
                  <Link
                    href={c.slug ? `/gear/${c.slug}` : "/gear"}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center rounded-full border px-4 font-medium whitespace-nowrap",
                      active ? "border-ink bg-ink text-surface" : "border-line bg-surface hover:border-ink",
                    )}
                  >
                    {c.name}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <Suspense fallback={<GearGridSkeleton count={4} />}>
          <Results category={category} searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={null}>
          <Selection />
        </Suspense>
      </div>
    </>
  );
}

/** The bar with what is selected so far, priced on the server for the chosen dates. */
async function Selection() {
  const t = getMessages();
  const [lines, dates] = await Promise.all([getCartLines(), getChosenDates()]);
  const quote = lines.length && dates ? await quoteCart(lines, dates) : null;
  return (
    <SelectionBar
      cart={serializeCart(lines)}
      total={quote ? `${formatRs(quote.rentalFee)}, ${plural(t.common.days, quote.days)}` : null}
      allFree={!quote || quote.allFree}
    />
  );
}

async function Results({ category, searchParams }: { category: string | null; searchParams: SearchParams }) {
  const t = getMessages();
  const [catalogue, params, dates] = await Promise.all([getCatalogue(), searchParams, getChosenDates()]);
  const availability = dates ? await getAvailability(dates) : null;
  const { filters, sort } = parseFilters(params);
  const [here, place] = await Promise.all([forChosenPlace(catalogue.products), getChosenPlace()]);
  const inCategory = here.filter((p) => !category || p.categorySlug === category);
  const noneHere = here.length === 0 && catalogue.products.length > 0;
  const matched = applyFilters(inCategory, filters, availability);
  // With dates chosen only free gear shows (owner, 20 Dec 2026); say how much is hidden, never hide silently.
  const hiddenNotFree = availability && filters.freeOnly !== false ? applyFilters(inCategory, { ...filters, freeOnly: false }, availability).length - matched.length : 0;
  const sorted = sortProducts(matched, sort, availability);
  const show = Math.min(Math.max(PAGE, Number(params.show) || PAGE), 600);
  const shown = sorted.slice(0, show);
  // Saved for Reports (words, dates, how many found and free): only on a typed search, first page.
  if (filters.q && !params.show) {
    logSearch(filters.q, dates, matched.length, availability ? matched.filter((m) => (availability.get(m.product.id)?.freeUnits ?? 0) > 0).length : null);
  }
  const byId = new Map(catalogue.products.map((p) => [p.id, p]));

  const facets: Facets = {
    brands: catalogue.brands.filter((b) => inCategory.some((p) => p.brandSlug === b.slug)),
    mounts: [...new Set(inCategory.map((p) => p.mount).filter((m): m is string => Boolean(m)))].sort(),
    sensors: [...new Set(inCategory.map((p) => p.sensor).filter((m): m is string => Boolean(m)))].sort(),
  };
  const free = availability ? Object.fromEntries(inCategory.map((p) => [p.id, (availability.get(p.id)?.freeUnits ?? 0) > 0])) : null;
  const light = inCategory.map(({ id, slug, name, summary, categorySlug, brandSlug, brandName, mount, sensor, shootTypes, searchTerms, dailyPrice, popular, createdAt, isDemo }) => ({
    id, slug, name, summary, categorySlug, brandSlug, brandName, mount, sensor, shootTypes, searchTerms, dailyPrice, popular, createdAt, isDemo,
  }));
  const controls = { facets, items: light, free, filters, sort };
  const base = category ? `/gear/${category}` : "/gear";

  return (
    <div className="grid gap-6 md:grid-cols-[240px_1fr] md:gap-8">
      <CatalogueSidebar {...controls} />
      <div className="flex min-w-0 flex-col gap-3 md:gap-4">
        <form role="search" action={base} className="flex gap-2">
          <label htmlFor="gear-q" className="sr-only">
            {t.site.searchLabel}
          </label>
          <input id="gear-q" name="q" type="search" enterKeyHint="search" defaultValue={filters.q ?? ""} placeholder={t.site.searchPlaceholder} className={cn(inputClass, "min-w-0 flex-1")} />
          <button type="submit" aria-label={t.site.searchSubmit} className="flex size-12 shrink-0 items-center justify-center rounded-card border border-ink bg-surface">
            <Search aria-hidden className="size-5" />
          </button>
        </form>
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
          <p aria-live="polite" className="text-muted">
            {filters.q ? `${fill(t.catalogue.searchFor, { q: filters.q })} · ` : ""}
            {plural(t.catalogue.results, sorted.length)}
          </p>
          {filters.q && (
            <Link href={`${base}${filtersToSearch({ ...filters, q: undefined }, sort)}`} className="flex min-h-11 items-center gap-1 font-medium underline underline-offset-4">
              <X aria-hidden className="size-4" />
              {t.catalogue.clearSearch}
            </Link>
          )}
          {/* Phones: count, Filters and Sort share one row, so gear starts higher on the screen. */}
          <CatalogueButtons {...controls} />
          <CatalogueSortSelect {...controls} />
        </div>

        {hiddenNotFree > 0 && (
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
            {plural(t.catalogue.hiddenNotFree, hiddenNotFree)}
            <Link href={`${base}${filtersToSearch({ ...filters, freeOnly: false }, sort)}`} scroll={false} className="flex min-h-11 items-center font-medium text-ink underline underline-offset-4">
              {t.catalogue.showNotFree}
            </Link>
          </p>
        )}
        {availability && filters.freeOnly === false && (
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
            {t.catalogue.showingAll}
            <Link href={`${base}${filtersToSearch({ ...filters, freeOnly: undefined }, sort)}`} scroll={false} className="flex min-h-11 items-center font-medium text-ink underline underline-offset-4">
              {t.catalogue.onlyFreeLink}
            </Link>
          </p>
        )}
        {sorted.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-card border border-line bg-surface p-5">
            <h2 className="text-xl font-bold">{inCategory.length ? t.catalogue.emptyTitle : noneHere ? fill(t.catalogue.emptyPlace, { place: place.name }) : t.catalogue.emptyCatalogue}</h2>
            {inCategory.length > 0 && <p className="text-muted">{t.catalogue.emptyBody}</p>}
            <div className="flex flex-wrap gap-2">
              {noneHere && <ChangePlaceButton />}
              {inCategory.length > 0 && (
                <ButtonLink href={base} variant="secondary">
                  {t.catalogue.clearAll}
                </ButtonLink>
              )}
              <ButtonLink href={whatsappLink(filters.q ? `Hi! Do you have ${filters.q} to rent?` : undefined)} variant="secondary">
                {t.catalogue.askWhatsApp}
              </ButtonLink>
            </div>
          </div>
        ) : (
          <>
            <GearGrid products={shown.map((p) => byId.get(p.id)!)} keepOrder selectable priorityCount={2} className="md:grid-cols-3" />
            {sorted.length > shown.length && (
              <ButtonLink href={`${base}${filtersToSearch(filters, sort)}${filtersToSearch(filters, sort) ? "&" : "?"}show=${show + PAGE}`} scroll={false} variant="secondary" className="self-center">
                {t.catalogue.showMore}
              </ButtonLink>
            )}
          </>
        )}
      </div>
    </div>
  );
}
