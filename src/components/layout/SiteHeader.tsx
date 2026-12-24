"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Menu, Search, X, Phone } from "lucide-react";
import { Wordmark } from "@/components/brand/Logo";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { business, whatsappLink } from "@/config/business";
import { cn } from "@/lib/cn";
import { WhatsAppIcon } from "./icons";
import { ThemeButton } from "@/components/ui/ThemeButton";
import { useModalDialog } from "@/components/ui/useModalDialog";

/** `menuOnly`: in the phone menu, not in the computer header. */
export type NavLink = { href: string; label: string; menuOnly?: boolean };

type Props = {
  /** Desktop header links. Only features that are built appear here. */
  links: NavLink[];
  onSearch?: () => void;
  /** Extra desktop items such as the date selector and booking button. */
  desktopExtras?: React.ReactNode;
  /** Opening hours for the menu, from Settings. */
  hoursLabel?: string;
  /** The language switch appears once Sinhala text exists (Phase 5). */
  showLanguage?: boolean;
};

const iconButton =
  "flex size-11 items-center justify-center rounded-card text-white hover:bg-white/10";

/**
 * Phone: 56px black bar with the wordmark, WhatsApp, search and menu. Hides when scrolling down,
 * returns when scrolling up. Desktop: header links instead of the bottom bar.
 */
export function SiteHeader({
  links,
  onSearch,
  desktopExtras,
  hoursLabel,
  showLanguage = true,
}: Props) {
  const t = useMessages();
  const [hidden, setHidden] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const delta = y - lastY.current;
        if (y < 56) setHidden(false);
        else if (delta > 6) setHidden(true);
        else if (delta < -6) setHidden(false);
        lastY.current = y;
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 bg-white p-3 text-black focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t.nav.skipToContent}
      </a>
      <header
        className={cn(
          "sticky top-0 z-30 bg-black pt-[env(safe-area-inset-top)] text-white transition-transform duration-200",
          hidden && !menuOpen && "-translate-y-full md:translate-y-0",
        )}
      >
        <div className="mx-auto flex h-14 max-w-content items-center gap-2 pr-1 pl-4 sm:pr-3 sm:pl-6">
          <Link
            href="/"
            className="flex h-11 items-center rounded-card"
            aria-label={t.brand.name}
          >
            <Wordmark on="dark" title="" className="h-[18px] w-auto sm:h-5" />
          </Link>
          <nav aria-label={t.nav.mainNav} className="ml-2 hidden md:block xl:ml-8">
            <ul className="flex items-center gap-1">
              {links.filter((l) => !l.menuOnly).map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="flex h-11 items-center rounded-card px-2 font-medium whitespace-nowrap text-white hover:bg-white/10 xl:px-3"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            {desktopExtras && (
              <div className="hidden items-center gap-2 lg:flex">
                {desktopExtras}
              </div>
            )}
            <ThemeButton />
            {onSearch && (
              <button
                type="button"
                className={iconButton}
                aria-label={t.nav.search}
                onClick={onSearch}
              >
                <Search aria-hidden className="size-6" />
              </button>
            )}
            <button
              type="button"
              className={cn(iconButton, "md:hidden")}
              aria-label={t.nav.menu}
              aria-expanded={menuOpen}
              aria-controls="site-menu"
              onClick={() => setMenuOpen(true)}
            >
              <Menu aria-hidden className="size-6" />
            </button>
          </div>
        </div>
      </header>
      <MenuPanel
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        links={links}
        hoursLabel={hoursLabel}
        showLanguage={showLanguage}
      />
    </>
  );
}

/** Full-screen black menu: large links, language switch, opening hours, phone and WhatsApp. */
function MenuPanel({
  open,
  onClose,
  links,
  hoursLabel,
  showLanguage,
}: {
  open: boolean;
  onClose: () => void;
  links: NavLink[];
  hoursLabel?: string;
  showLanguage: boolean;
}) {
  const t = useMessages();
  const ref = useRef<HTMLDialogElement>(null);
  const [lang, setLang] = useState<"en" | "si">("en");

  useModalDialog(ref, open, onClose);

  useEffect(() => {
    // Phase 5 adds Sinhala text; for now this switches the page language so the Sinhala font can be checked.
    document.documentElement.lang = lang;
  }, [lang]);

  return (
    <dialog
      id="site-menu"
      ref={ref}
      aria-label={t.nav.menu}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-black p-0 text-white backdrop:bg-black"
    >
      <div className="flex h-full flex-col overflow-y-auto pt-[env(safe-area-inset-top)] pb-[max(24px,env(safe-area-inset-bottom))]">
        <div className="flex h-14 items-center justify-between pr-1 pl-4">
          <Wordmark
            on="dark"
            title={t.brand.name}
            className="h-[18px] w-auto"
          />
          <button
            type="button"
            onClick={onClose}
            className={iconButton}
            aria-label={t.common.close}
          >
            <X aria-hidden className="size-6" />
          </button>
        </div>
        <nav aria-label={t.nav.mainNav} className="px-4 pt-6">
          <ul className="flex flex-col">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  onClick={onClose}
                  className="flex min-h-14 items-center font-heading text-3xl font-bold"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-auto flex flex-col gap-6 px-4 pt-10">
          {showLanguage && (
            <fieldset>
              <legend className="mb-2 text-sm text-white/70">
                {t.nav.language}
              </legend>
              <div className="flex gap-2">
                {(["en", "si"] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    lang={l}
                    aria-pressed={lang === l}
                    onClick={() => setLang(l)}
                    className={cn(
                      "min-h-11 rounded-card border px-4 font-medium",
                      lang === l
                        ? "border-white bg-white text-black"
                        : "border-white/40 text-white",
                    )}
                  >
                    {t.languages[l]}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <div>
            <p className="text-sm text-white/70">{t.nav.openingHours}</p>
            <p>{hoursLabel ?? t.nav.hoursValue}</p>
          </div>
          <div className="flex flex-col gap-2">
            <a
              href={`tel:${business.phoneE164}`}
              className="flex min-h-11 items-center gap-3 font-medium"
            >
              <Phone aria-hidden className="size-5" />
              <span>{fill(t.nav.call, { phone: business.phoneDisplay })}</span>
            </a>
            <a
              href={whatsappLink()}
              className="flex min-h-11 items-center gap-3 font-medium text-magenta-light"
            >
              <WhatsAppIcon className="size-5" />
              <span>{t.nav.whatsapp}</span>
            </a>
          </div>
        </div>
      </div>
    </dialog>
  );
}
