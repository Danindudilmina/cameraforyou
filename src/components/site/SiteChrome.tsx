"use client";

import { useId, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, Search } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { BottomNav } from "@/components/layout/BottomNav";
import { useActionBarState } from "@/components/layout/action-bar";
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
import { whatsappLink } from "@/config/business";
import { WhatsAppIcon } from "@/components/layout/icons";

/** Checkout is a focused form, so it never has the bottom nav. */
const FOCUSED = /^\/checkout/;
/** Product and kit pages always end in an action bar: the nav stays away while they load. */
const OWN_ACTION_BAR = /^\/gear\/[^/]+\/[^/]+$|^\/kits\/[^/]+$/;
/** No floating button over the checkout fields, or on a booking page (it has its own WhatsApp button). WhatsApp stays in the menu and footer. */
const NO_WA_BUTTON = /^\/(checkout|booking\/)/;
/** The gear lists have a bar across the bottom on wider screens too, once something is selected. */
const WIDE_BAR = /^\/gear(\/[^/]+)?$/;
/** On a phone it sat on the prices and Select buttons of these lists. */
const NO_WA_ON_PHONE = /^\/(gear|kits|cart|saved)/;

export function SiteChrome({
  hoursLabel,
  showKits = false,
  showFinder = false,
  children,
}: {
  hoursLabel: string;
  showKits?: boolean;
  showFinder?: boolean;
  children: React.ReactNode;
}) {
  const t = useMessages();
  const pathname = usePathname();
  const [searchOpen, setSearchOpen] = useState(false);
  const bar = useActionBarState();
  // Hidden only when something takes its place (owner, 22 Dec 2026): an empty Booking tab keeps the menu.
  const navHidden = FOCUSED.test(pathname) || bar === "bar" || (bar === "unknown" && OWN_ACTION_BAR.test(pathname));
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
      <div data-focused={FOCUSED.test(pathname) || undefined} className={cn("group/site flex min-h-[calc(100dvh-56px)] flex-col", navHidden ? "pb-[calc(96px+var(--safe-bottom))] md:pb-0" : "pb-[calc(56px+var(--safe-bottom))] md:pb-0")}>{children}</div>
      {!navHidden && <BottomNav withBooking bookingCount={count} />}
      {!NO_WA_BUTTON.test(pathname) && <WhatsAppButton raised={navHidden} aboveWideBar={bar === "bar" && WIDE_BAR.test(pathname)} besideBar={bar === "bar" || NO_WA_ON_PHONE.test(pathname)} />}
      <SearchSheet open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}

/**
 * Floating WhatsApp button (owner, 20 Dec 2026), in place of the header icon. Bottom right, above
 * the bottom nav or the page's own action bar, so it never covers a main button. Black with a white
 * icon. On phones it steps aside while a page's own bar is there (choosing gear, booking), where it
 * covered prices and buttons; WhatsApp is still in the menu and footer (the one magenta button per view stays the page's main action); opens the free wa.me link.
 */
function WhatsAppButton({ raised, aboveWideBar, besideBar }: { raised: boolean; aboveWideBar: boolean; besideBar: boolean }) {
  const t = useMessages();
  return (
    <a
      href={whatsappLink()}
      aria-label={t.nav.whatsapp}
      className={cn(
        "fixed right-4 z-30 flex size-14 items-center justify-center rounded-full border border-white/25 bg-black text-white shadow-md md:right-6",
        aboveWideBar ? "md:bottom-[calc(76px+16px+max(12px,var(--safe-bottom)))]" : "md:bottom-[calc(24px+var(--safe-bottom))]",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-magenta",
        besideBar && "max-md:hidden",
        raised ? "bottom-[calc(96px+var(--safe-bottom))]" : "bottom-[calc(56px+16px+var(--safe-bottom))]",
      )}
    >
      <WhatsAppIcon className="size-7" />
    </a>
  );
}

function HeaderDates() {
  const t = useMessages();
  const { dates, place, places, openDates } = useDates();
  return (
    <button
      type="button"
      onClick={() => openDates()}
      className="flex h-11 items-center gap-2 rounded-card border border-white/30 px-3 text-sm font-medium whitespace-nowrap text-white hover:bg-white/10"
    >
      <CalendarDays aria-hidden className="size-5" />
      <span>
        {places.length > 1 && <span>{place.name} · </span>}
        {dates ? <DatesSummary dates={dates} short /> : t.site.datesChoose}
      </span>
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
