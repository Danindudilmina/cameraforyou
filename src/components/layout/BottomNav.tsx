"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { useRegisterActionBar } from "./action-bar";
import {
  AccountIcon,
  BookingIcon,
  GearIcon,
  HomeIcon,
  SavedIcon,
} from "./icons";

type Item = {
  href: string;
  label: string;
  Icon: typeof HomeIcon;
  badge?: number;
  badgeLabel?: string;
};

/**
 * Phone bottom bar. Only built features appear: Phase 2 has Home, Gear and Saved;
 * Booking (with item count) and Account join in Phase 3 (`withBooking`).
 * The current page is magenta with a filled icon. Hidden on desktop, and replaced by the
 * main action bar on product, cart, checkout and handover screens.
 */
export function BottomNav({
  bookingCount = 0,
  currentOverride,
  withBooking = false,
}: {
  bookingCount?: number;
  currentOverride?: string;
  withBooking?: boolean;
}) {
  const t = useMessages();
  const pathname = usePathname();
  const current = currentOverride ?? pathname;
  const items: Item[] = withBooking
    ? [
        { href: "/", label: t.nav.home, Icon: HomeIcon },
        { href: "/gear", label: t.nav.gear, Icon: GearIcon },
        {
          href: "/cart",
          label: t.nav.booking,
          Icon: BookingIcon,
          badge: bookingCount,
          badgeLabel: fill(t.nav.bookingCount, { n: bookingCount }),
        },
        { href: "/account", label: t.nav.account, Icon: AccountIcon },
      ]
    : [
        { href: "/", label: t.nav.home, Icon: HomeIcon },
        { href: "/gear", label: t.nav.gear, Icon: GearIcon },
        { href: "/saved", label: t.site.saved, Icon: SavedIcon },
      ];
  const isCurrent = (href: string) =>
    // A placed booking belongs to Booking, saved gear to Account.
    href === "/" ? current === "/" : current.startsWith(href) || (href === "/cart" && current.startsWith("/booking/")) || (href === "/account" && withBooking && current === "/saved");

  return (
    <nav
      aria-label={t.nav.mainNav}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[var(--safe-bottom)] md:hidden"
    >
      <ul className="mx-auto grid h-14 max-w-content grid-flow-col auto-cols-fr">
        {items.map(({ href, label, Icon, badge, badgeLabel }) => {
          const active = isCurrent(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  // Large text: grows a little, never wider than the screen.
                  "flex h-full flex-col items-center justify-center gap-0.5 text-[length:min(0.75rem,15px)] leading-4 font-medium",
                  active ? "text-magenta" : "text-muted",
                )}
              >
                <span className="relative">
                  <Icon filled={active} className="size-6" />
                  {badge ? (
                    <span className="absolute -top-1.5 -right-2.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ink px-1 text-[11px] font-bold text-surface tabular">
                      <span aria-hidden>{badge}</span>
                      <span className="sr-only">{badgeLabel}</span>
                    </span>
                  ) : null}
                </span>
                <span>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Main action bar fixed to the bottom on phones. Replaces the bottom nav; only one bar at a time.
 * One layer above the nav, so it covers it until the nav has stepped aside.
 */
export function ActionBar({ children }: { children: React.ReactNode }) {
  useRegisterActionBar();
  return (
    <div className="fixed inset-x-0 bottom-0 z-31 border-t border-line bg-surface px-4 pt-2 pb-[max(8px,var(--safe-bottom))] md:hidden">
      <div className="mx-auto flex max-w-content items-center gap-3">
        {children}
      </div>
    </div>
  );
}
