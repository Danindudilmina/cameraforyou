"use client";

import Link from "next/link";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { formatRs } from "@/lib/format";
import { ButtonLink } from "@/components/ui/Button";
import { SavedIcon } from "@/components/layout/icons";
import { setSaved, useSaved } from "./saved-store";

export type SavedItem = { id: string; href: string; name: string; summary: string | null; dailyPrice: number; image: string | null };

export function SavedList({ items }: { items: SavedItem[] }) {
  const t = useMessages();
  const ids = useSaved();
  const byId = new Map(items.map((i) => [i.id, i]));
  // Gear that was removed from the catalogue simply drops out of the list.
  const saved = ids.map((id) => byId.get(id)).filter((x): x is SavedItem => Boolean(x));

  if (saved.length === 0) {
    return (
      <div className="flex items-start gap-3 rounded-card border border-line bg-surface p-3">
        <SavedIcon className="mt-0.5 size-6 shrink-0 text-muted" />
        <p className="flex-1 text-sm text-muted">{t.saved.empty}</p>
        <ButtonLink href="/gear" variant="secondary" className="shrink-0">
          {t.saved.browse}
        </ButtonLink>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-3 md:grid md:grid-cols-2">
      {saved.map((item) => (
        <li key={item.id} className="flex items-center gap-3 rounded-card border border-line bg-surface p-3">
          <Link href={item.href} className="flex min-w-0 flex-1 items-center gap-3">
            <span className="flex aspect-[4/3] w-24 shrink-0 items-center justify-center overflow-hidden rounded bg-off-white text-center text-xs text-muted">
              {item.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.image} alt="" width={96} height={72} className="h-full w-full bg-white object-contain" loading="lazy" />
              ) : (
                <span aria-hidden className="p-1">
                  {item.name}
                </span>
              )}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="font-semibold">{item.name}</span>
              {item.summary && <span className="truncate text-sm text-muted">{item.summary}</span>}
              <span className="text-sm tabular">
                <span className="font-semibold">{formatRs(item.dailyPrice)}</span> {t.common.perDay}
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setSaved(item.id, false)}
            aria-label={fill(t.product.unsaveLabel, { name: item.name })}
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-card text-magenta-dark hover:bg-off-white"
          >
            <SavedIcon filled className="size-6" />
          </button>
        </li>
      ))}
    </ul>
  );
}
