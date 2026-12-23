"use client";

import { useId, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpDown, SlidersHorizontal } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { afterDialogClosed } from "@/components/ui/useModalDialog";
import { Button } from "@/components/ui/Button";
import { Checkbox, inputClass } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { fill, plural } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { activeFilterCount, applyFilters, filtersToSearch, sortKeys, type Availability, type CatalogueProduct, type Filters, type SortKey } from "@/lib/catalogue/search";
import { shootTypeKeys } from "./ShootTypeRow";
import { Select } from "@/components/ui/Select";

export type Facets = {
  brands: { slug: string; name: string }[];
  mounts: string[];
  sensors: string[];
};

type Props = {
  facets: Facets;
  /** Products in this category, for live result counts while choosing filters. */
  items: CatalogueProduct[];
  /** product id -> free on the chosen dates */
  free: Record<string, boolean> | null;
  filters: Filters;
  sort: SortKey;
};

function useApply() {
  const router = useRouter();
  const pathname = usePathname();
  return (f: Filters, sort: SortKey) => router.push(`${pathname}${filtersToSearch(f, sort)}`, { scroll: false });
}

const availabilityMap = (free: Record<string, boolean> | null) =>
  free ? new Map<string, Availability>(Object.entries(free).map(([id, ok]) => [id, { freeUnits: ok ? 1 : 0, nextFree: null }])) : null;

/** Icon above a small word, so both fit beside the search box on a phone. */
const rowButton = "flex min-h-12 min-w-12 flex-col items-center justify-center gap-0.5 rounded-card border border-ink bg-surface px-2 text-xs font-semibold hover:bg-hover";

/** Phone: Filters and Sort buttons that open bottom sheets. */
export function CatalogueButtons(props: Props) {
  const t = useMessages();
  const apply = useApply();
  const [open, setOpen] = useState<"filters" | "sort" | null>(null);
  const [draft, setDraft] = useState<Filters>(props.filters);
  const count = activeFilterCount(props.filters);
  const results = applyFilters(props.items, { ...draft, q: props.filters.q }, availabilityMap(props.free)).length;

  return (
    <div className="flex shrink-0 gap-2 md:hidden">
      <button
        type="button"
        className={rowButton}
        onClick={() => {
          setDraft(props.filters);
          setOpen("filters");
        }}
      >
        <SlidersHorizontal aria-hidden className="size-5" />
        {count ? fill(t.catalogue.filtersCount, { n: count }) : t.catalogue.filters}
      </button>
      <button type="button" className={rowButton} onClick={() => setOpen("sort")}>
        <ArrowUpDown aria-hidden className="size-5" />
        {t.catalogue.sort}
      </button>

      <Sheet
        open={open === "filters"}
        onClose={() => setOpen(null)}
        title={t.catalogue.filters}
        footer={
          <div className="flex items-center gap-3">
            <Button variant="ghost" className="shrink-0" onClick={() => setDraft({ q: props.filters.q })}>
              {t.catalogue.clearAll}
            </Button>
            <Button
              size="lg"
              onClick={() => {
                setOpen(null);
                afterDialogClosed(() => apply(draft, props.sort));
              }}
            >
              {plural(t.catalogue.showResults, results)}
            </Button>
          </div>
        }
      >
        <FilterFields facets={props.facets} value={draft} onChange={setDraft} hasDates={props.free !== null} />
      </Sheet>

      <Sheet open={open === "sort"} onClose={() => setOpen(null)} title={t.catalogue.sortTitle}>
        <SortOptions
          value={props.sort}
          onChange={(s) => {
            setOpen(null);
            afterDialogClosed(() => apply(props.filters, s));
          }}
        />
      </Sheet>
    </div>
  );
}

/** Desktop: sort beside the item count, above the results (phones use the Sort sheet). */
export function CatalogueSortSelect(props: Props) {
  const t = useMessages();
  const apply = useApply();
  const id = useId();
  return (
    <div className="hidden items-center gap-2 md:flex">
      <label htmlFor={id} className="whitespace-nowrap text-muted">
        {t.catalogue.sortTitle}
      </label>
      <Select id={id} className={cn(inputClass, "w-auto min-w-52")} value={props.sort} onChange={(e) => apply(props.filters, e.target.value as SortKey)}>
        {sortKeys.map((k) => (
          <option key={k} value={k}>
            {t.catalogue.sortOptions[k]}
          </option>
        ))}
      </Select>
    </div>
  );
}

/** Desktop: filters on the left, applied straight away. */
export function CatalogueSidebar(props: Props) {
  const t = useMessages();
  const apply = useApply();
  return (
    <aside className="hidden flex-col gap-6 md:flex" aria-label={t.catalogue.filters}>
      <FilterFields facets={props.facets} value={props.filters} onChange={(f) => apply(f, props.sort)} hasDates={props.free !== null} />
      {activeFilterCount(props.filters) > 0 && (
        <Button variant="secondary" onClick={() => apply({ q: props.filters.q }, props.sort)}>
          {t.catalogue.clearAll}
        </Button>
      )}
    </aside>
  );
}

function SortOptions({ value, onChange }: { value: SortKey; onChange: (s: SortKey) => void }) {
  const t = useMessages();
  const name = useId();
  return (
    <fieldset className="flex flex-col">
      <legend className="sr-only">{t.catalogue.sortTitle}</legend>
      {sortKeys.map((k) => (
        <label key={k} className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-line last:border-b-0">
          <input type="radio" name={name} className="size-5 accent-magenta" checked={value === k} onChange={() => onChange(k)} />
          <span className={cn(value === k && "font-semibold")}>{t.catalogue.sortOptions[k]}</span>
        </label>
      ))}
    </fieldset>
  );
}

function toggle(list: string[] | undefined, v: string): string[] {
  const l = list ?? [];
  return l.includes(v) ? l.filter((x) => x !== v) : [...l, v];
}

function FilterFields({ facets, value, onChange, hasDates }: { facets: Facets; value: Filters; onChange: (f: Filters) => void; hasDates: boolean }) {
  const t = useMessages();
  const minId = useId();
  const maxId = useId();
  const group = (legend: string, options: { value: string; label: string }[], key: "brands" | "mounts" | "sensors" | "shoot") =>
    options.length > 0 && (
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-semibold">{legend}</legend>
        {options.map((o) => (
          <Checkbox key={o.value} label={o.label} checked={value[key]?.includes(o.value) ?? false} onChange={() => onChange({ ...value, [key]: toggle(value[key], o.value) })} />
        ))}
      </fieldset>
    );

  const num = (s: string) => {
    const n = Number(s.replace(/[^\d]/g, ""));
    return s.trim() === "" || !Number.isFinite(n) ? undefined : n;
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Checkbox
          label={t.catalogue.freeOnly}
          checked={value.freeOnly !== false && hasDates}
          disabled={!hasDates}
          onChange={() => onChange({ ...value, freeOnly: value.freeOnly === false ? undefined : false })}
        />
        {!hasDates && <p className="pl-9 text-sm text-muted">{t.catalogue.freeOnlyNeedsDates}</p>}
      </div>
      {group(
        t.catalogue.brand,
        facets.brands.map((b) => ({ value: b.slug, label: b.name })),
        "brands",
      )}
      {group(
        t.catalogue.mount,
        facets.mounts.map((m) => ({ value: m, label: m })),
        "mounts",
      )}
      {group(
        t.catalogue.sensor,
        facets.sensors.map((m) => ({ value: m, label: m })),
        "sensors",
      )}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">{t.catalogue.price}</legend>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor={minId} className="text-sm">
              {t.catalogue.minPrice}
            </label>
            <input
              id={minId}
              inputMode="numeric"
              className={inputClass}
              defaultValue={value.minPrice ?? ""}
              key={`min-${value.minPrice ?? ""}`}
              onBlur={(e) => onChange({ ...value, minPrice: num(e.target.value) })}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={maxId} className="text-sm">
              {t.catalogue.maxPrice}
            </label>
            <input
              id={maxId}
              inputMode="numeric"
              className={inputClass}
              defaultValue={value.maxPrice ?? ""}
              key={`max-${value.maxPrice ?? ""}`}
              onBlur={(e) => onChange({ ...value, maxPrice: num(e.target.value) })}
            />
          </div>
        </div>
      </fieldset>
      {/* Shoot type is a hint, not a spec: last in the list (owner, 20 Dec 2026). */}
      {group(
        t.catalogue.shoot,
        shootTypeKeys.map((k) => ({ value: k, label: t.shootTypes[k] })),
        "shoot",
      )}
    </div>
  );
}
