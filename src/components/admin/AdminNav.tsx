"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMessages } from "@/i18n/client";
import { cn } from "@/lib/cn";

/** Admin sections. Only built screens appear. */
export function AdminNav({ isOwner }: { isOwner: boolean }) {
  const t = useMessages().admin;
  const pathname = usePathname();
  const items = isOwner
    ? [
        { href: "/admin/today", label: t.todayNav },
        { href: "/admin/calendar", label: t.calendarNav },
        { href: "/admin/bookings", label: t.bookingsNav },
        { href: "/admin/gear", label: t.gearNav },
        { href: "/admin/settings", label: t.settingsNav },
      ]
    : [
        { href: "/admin/today", label: t.todayNav },
        { href: "/admin/calendar", label: t.calendarNav },
        { href: "/admin/bookings", label: t.bookingsNav },
        { href: "/admin/settings", label: t.settingsNav },
      ];
  return (
    <nav aria-label={t.adminNav} className="no-scrollbar flex overflow-x-auto">
      {items.map((i) => {
        const active = pathname.startsWith(i.href);
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-12 items-center border-b-2 px-4 font-semibold whitespace-nowrap",
              active ? "border-magenta text-ink" : "border-transparent text-muted hover:text-ink",
            )}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
