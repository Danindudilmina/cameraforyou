"use client";

import { useRef } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useMessages } from "@/i18n/client";

export const shootTypeKeys = ["wedding", "portrait", "travel", "video", "wildlife", "events"] as const;

/** Swipe row of shoot types. Swiping is optional: the visible arrow button scrolls too. */
export function ShootTypeRow() {
  const t = useMessages();
  const ref = useRef<HTMLUListElement>(null);
  return (
    <div className="relative">
      <ul ref={ref} className="no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto scroll-smooth px-4 pr-16 sm:mx-0 sm:flex-wrap sm:px-0 sm:pr-0">
        {shootTypeKeys.map((k) => (
          <li key={k} className="shrink-0 snap-start">
            <Link
              href={`/gear?shoot=${k}`}
              className="flex min-h-11 items-center rounded-full border border-ink bg-surface px-4 font-medium whitespace-nowrap hover:bg-off-white"
            >
              {t.shootTypes[k]}
            </Link>
          </li>
        ))}
      </ul>
      <button
        type="button"
        aria-label={t.home.moreShootTypes}
        onClick={() => ref.current?.scrollBy({ left: ref.current.clientWidth * 0.7, behavior: "smooth" })}
        className="absolute top-0 -right-1 flex size-11 items-center justify-center rounded-full border border-line bg-surface sm:hidden"
      >
        <ChevronRight aria-hidden className="size-5" />
      </button>
    </div>
  );
}
