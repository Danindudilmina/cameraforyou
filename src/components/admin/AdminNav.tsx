"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, ClipboardList, Menu, ScanLine, Sun } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { cn } from "@/lib/cn";

/*
 * Admin menu: Today, Calendar, Scan (large, centre), Bookings, More.
 * Phones: a bar at the bottom. Wider screens: tabs under the header.
 * Screens with their own bottom action bar (pickup, return, gear editing) hide it:
 * only one bar at the bottom at a time.
 */

type Item = { href: string; label: string; Icon: typeof Sun; centre?: boolean };

const OWN_BAR = [/^\/admin\/bookings\/[^/]+\/(pickup|return)$/, /^\/admin\/gear\/(new|[0-9a-f-]{36})$/, /^\/admin\/kits\/(new|[0-9a-f-]{36})$/, /^\/admin\/coupons\/(new|[0-9a-f-]{36})$/, /^\/admin\/finder$/];

export function hidesAdminNav(path: string) {
  return OWN_BAR.some((r) => r.test(path));
}

export function AdminNav({ role }: { role: "owner" | "staff" | "partner" }) {
  const t = useMessages().admin;
  const pathname = usePathname();
  const items: Item[] =
    role === "partner"
      ? [
          { href: "/admin/scan", label: t.scan.nav, Icon: ScanLine, centre: true },
          { href: "/admin/more", label: t.more.nav, Icon: Menu },
        ]
      : [
          { href: "/admin/today", label: t.todayNav, Icon: Sun },
          { href: "/admin/calendar", label: t.calendarNav, Icon: CalendarDays },
          { href: "/admin/scan", label: t.scan.nav, Icon: ScanLine, centre: true },
          { href: "/admin/bookings", label: t.bookingsNav, Icon: ClipboardList },
          { href: "/admin/more", label: t.more.nav, Icon: Menu },
        ];
  const moreRoutes = ["/admin/more", "/admin/gear", "/admin/kits", "/admin/coupons", "/admin/finder", "/admin/reviews", "/admin/reports", "/admin/settings", "/admin/labels", "/admin/units"];
  const isActive = (href: string) => (href === "/admin/more" ? moreRoutes.some((r) => pathname.startsWith(r)) : pathname.startsWith(href));

  return (
    <>
      {/* Wider screens: tabs */}
      <nav aria-label={t.adminNav} className="no-scrollbar hidden overflow-x-auto md:flex">
        {items.map((i) => {
          const active = isActive(i.href);
          return (
            <Link
              key={i.href}
              href={i.href}
              aria-current={active ? "page" : undefined}
              className={cn("flex min-h-12 items-center gap-2 border-b-2 px-4 font-semibold whitespace-nowrap", active ? "border-magenta text-ink" : "border-transparent text-muted hover:text-ink")}
            >
              <i.Icon aria-hidden className="size-5" />
              {i.label}
            </Link>
          );
        })}
      </nav>

      {/* Phones: one bar at the bottom */}
      {!hidesAdminNav(pathname) && (
        <nav aria-label={t.adminNav} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
          <ul className="mx-auto grid h-16 max-w-content auto-cols-fr grid-flow-col">
            {items.map((i) => {
              const active = isActive(i.href);
              return (
                <li key={i.href} className="flex">
                  <Link
                    href={i.href}
                    aria-current={active ? "page" : undefined}
                    className={cn("flex flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium", active ? "text-magenta" : "text-muted")}
                  >
                    {i.centre ? (
                      <span className={cn("-mt-5 flex size-14 items-center justify-center rounded-full border-4 border-surface bg-ink text-surface", active && "ring-2 ring-magenta")}>
                        <i.Icon aria-hidden className="size-7" />
                      </span>
                    ) : (
                      <i.Icon aria-hidden className="size-6" />
                    )}
                    <span className={cn(i.centre && "font-semibold text-ink")}>{i.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </>
  );
}
