"use client";

import Link from "next/link";
import { Bookmark } from "lucide-react";
import { cn } from "@/lib/cn";
import { EmptyState } from "@/components/ui/EmptyState";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { formatRs } from "@/lib/format";
import { ButtonLink } from "@/components/ui/Button";
import { SavedIcon } from "@/components/layout/icons";
import { setSaved, useSaved } from "./saved-store";

export type SavedItem = { id: string; href: string; name: string; summary: string | null; dailyPrice: number; image: string | null };

/** `limit`: Account shows only the first few, with "See all" to the Saved gear page. */
export function SavedList({ items, limit }: { items: SavedItem[]; limit?: number }) {
  const t = useMessages();
  const ids = useSaved();
  const byId = new Map(items.map((i) => [i.id, i]));
  // Gear that was removed from the catalogue simply drops out of the list.
  const saved = ids.map((id) => byId.get(id)).filter((x): x is SavedItem => Boolean(x));

  if (saved.length === 0) {
    return (
      <EmptyState Icon={Bookmark} text={t.saved.empty} className={limit ? "py-6" : undefined}>
        <ButtonLink href="/gear" variant="secondary">
          {t.saved.browse}
        </ButtonLink>
      </EmptyState>
    );
  }

  return (
    <>
    <ul className={cn("flex flex-col gap-3", !limit && "md:grid md:grid-cols-2")}>
      {saved.slice(0, limit).map((item) => (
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
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-card text-magenta-dark hover:bg-hover"
          >
            <SavedIcon filled className="size-6" />
          </button>
        </li>
      ))}
    </ul>
    {limit && saved.length > limit && (
      <ButtonLink href="/saved" variant="secondary" className="self-start">
        {fill(t.saved.seeAll, { n: saved.length })}
      </ButtonLink>
    )}
    </>
  );
}
