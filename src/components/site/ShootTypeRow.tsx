"use client";

import Link from "next/link";
import { useMessages } from "@/i18n/client";

export const shootTypeKeys = ["wedding", "portrait", "travel", "video", "wildlife", "events"] as const;

/** Swipe row of shoot types on phones (no arrow button: owner, 22 Dec 2026); wraps onto lines from tablet size up. */
export function ShootTypeRow() {
  const t = useMessages();
  return (
    <div>
      <ul className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto scroll-smooth px-4 sm:mx-0 sm:scroll-px-0 sm:flex-wrap sm:px-0">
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
    </div>
  );
}
