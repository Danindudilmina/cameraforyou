"use client";

import { useId, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, Search } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { BottomNav } from "@/components/layout/BottomNav";
import { Sheet } from "@/components/ui/Sheet";
import { afterDialogClosed } from "@/components/ui/useModalDialog";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { useDates } from "./DatesProvider";
import { DatesSummary } from "./DatesSummary";
import { useCart } from "./cart-store";
import { cartCount } from "@/lib/booking/cart";

/** Product, cart and checkout pages show their own action bar, so the bottom nav steps aside (one bar at a time). */
const OWN_ACTION_BAR = /^\/gear\/[^/]+\/[^/]+$|^\/kits\/[^/]+$|^\/cart$|^\/checkout/;

export function SiteChrome({ hoursLabel, showKits = false, showFinder = false, children }: { hoursLabel: string; showKits?: boolean; showFinder?: boolean; children: React.ReactNode }) {
  const t = useMessages();
  const pathname = usePathname();
  const [searchOpen, setSearchOpen] = useState(false);
  const onProductPage = OWN_ACTION_BAR.test(pathname);
  const count = cartCount(useCart());

  return (
    <>
      <SiteHeader
        links={[
          { href: "/gear", label: t.nav.gear },
          ...(showKits ? [{ href: "/kits", label: t.nav.kits }] : []),
          ...(showFinder ? [{ href: "/finder", label: t.finder.navLink }] : []),
          { href: "/cart", label: count ? `${t.nav.booking} (${count})` : t.nav.booking },
          { href: "/account", label: t.nav.account },
        ]}
        onSearch={() => setSearchOpen(true)}
        hoursLabel={hoursLabel}
        showLanguage={false}
        desktopExtras={<HeaderDates />}
      />
      <div className={cn("flex min-h-[calc(100dvh-56px)] flex-col", onProductPage ? "pb-24 md:pb-0" : "pb-[calc(56px+env(safe-area-inset-bottom))] md:pb-0")}>
        {children}
      </div>
      {!onProductPage && <BottomNav withBooking bookingCount={count} />}
      <SearchSheet open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}

function HeaderDates() {
  const t = useMessages();
  const { dates, openDates } = useDates();
  return (
    <button
      type="button"
      onClick={() => openDates()}
      className="flex h-11 items-center gap-2 rounded-card border border-white/30 px-3 text-sm font-medium text-white hover:bg-white/10"
    >
      <CalendarDays aria-hidden className="size-5" />
      {dates ? <DatesSummary dates={dates} /> : t.site.datesChoose}
    </button>
  );
}

function SearchSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useMessages();
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState("");
  const submit = () => {
    const query = q.trim();
    onClose();
    afterDialogClosed(() => router.push(query ? `/gear?q=${encodeURIComponent(query)}` : "/gear"));
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t.site.searchTitle}
      footer={
        <Button size="lg" type="submit" form={`${id}-form`}>
          <Search aria-hidden className="size-5" />
          {t.site.searchSubmit}
        </Button>
      }
    >
      <form
        id={`${id}-form`}
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex flex-col gap-2"
      >
        <label htmlFor={id} className="font-medium">
          {t.site.searchLabel}
        </label>
        <input
          id={id}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder={t.site.searchPlaceholder}
          className={inputClass}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </form>
    </Sheet>
  );
}
