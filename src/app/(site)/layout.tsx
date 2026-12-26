import Link from "next/link";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { business, whatsappLink } from "@/config/business";
import { getPlaces, getPublicSettings, rulesFor } from "@/lib/catalogue/data";
import { placesHoursLabel } from "@/lib/catalogue/hours";
import { getFeatures } from "@/lib/features";
import { getKits } from "@/lib/catalogue/kits";
import { DatesProvider } from "@/components/site/DatesProvider";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Wordmark } from "@/components/brand/Logo";
import { WhatsAppIcon } from "@/components/layout/icons";
import { Mail, MapPin, Phone } from "lucide-react";
import { TrailRecorder } from "@/components/layout/trail";
import { Splash } from "@/components/site/Splash";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const t = getMessages();
  const [settings, places, features] = await Promise.all([getPublicSettings(), getPlaces(), getFeatures()]);
  const showKits = features.kits && (await getKits()).length > 0;
  const hours = placesHoursLabel((slug) => rulesFor(settings, slug), places, t);

  return (
    <DatesProvider rules={settings.rules} rulesByPlace={settings.rulesByPlace} graceHours={settings.graceHours} places={places}>
      <SiteChrome hoursLabel={hours} showKits={showKits} showFinder={features.gear_finder}>
        <Splash />
        <TrailRecorder />
        <main id="main" className="flex-1">
          {children}
        </main>
        {/* While booking (SMALL_FOOTER in SiteChrome) only the phone, WhatsApp and policy lines: nothing that leads away from finishing. */}
        <footer className="bg-black text-white md:pb-[var(--safe-bottom)]">
          <div className="mx-auto grid max-w-content gap-4 px-4 py-6 group-data-[focused]/site:py-2 sm:grid-cols-2 sm:px-6 md:grid-cols-3 md:gap-8 md:py-10">
            <div className="group-data-[focused]/site:hidden flex flex-wrap content-start items-center justify-between gap-x-3 gap-y-2 md:flex-col md:items-start md:justify-start md:gap-3">
              <Wordmark on="dark" title={t.brand.name} className="h-5 w-auto" />
              <p className="text-xs tracking-wide text-white/70 md:text-sm">{t.brand.taglineShort}</p>
            </div>
            <div className="group-data-[focused]/site:hidden flex flex-col gap-1">
              <h2 className="font-semibold">{t.site.footerVisit}</h2>
              {/* One line on phones, a list on computers. */}
              <div className="flex flex-wrap gap-x-4 md:flex-col">
              {places.map((p) =>
                p.mapUrl ? (
                  <a key={p.slug} href={p.mapUrl} className="flex min-h-11 items-center gap-2 text-white/80 underline underline-offset-4">
                    <MapPin aria-hidden className="size-4" />
                    {p.name}
                  </a>
                ) : (
                  <p key={p.slug} className="flex min-h-11 items-center gap-2 text-white/80">
                    <MapPin aria-hidden className="size-4" />
                    {p.name}
                  </p>
                ),
              )}
              </div>
              <p className="text-white/80">
                {t.site.footerHours}: {hours}
              </p>
            </div>
            <div className="flex flex-col group-data-[focused]/site:col-span-full group-data-[focused]/site:flex-row group-data-[focused]/site:flex-wrap group-data-[focused]/site:gap-x-6">
              <a href={whatsappLink()} className="flex min-h-11 items-center gap-3 font-medium">
                <WhatsAppIcon className="size-5" />
                {t.site.messageUs}
              </a>
              <a href={`tel:${business.phoneE164}`} className="flex min-h-11 items-center gap-3 font-medium">
                <Phone aria-hidden className="size-5" />
                {fill(t.site.callUs, { phone: business.phoneDisplay })}
              </a>
              <a href={`mailto:${business.email}`} className="group-data-[focused]/site:hidden flex min-h-11 items-center gap-3 font-medium break-all">
                <Mail aria-hidden className="size-5 shrink-0" />
                {business.email}
              </a>
            </div>
          </div>
          <nav aria-label={t.policies.footer} className="mx-auto flex max-w-content flex-wrap gap-x-6 border-t border-white/15 px-4 py-2 text-sm md:py-4 sm:px-6">
            <Link href="/terms" className="flex min-h-11 items-center text-white/80 underline-offset-4 hover:underline">
              {t.policies.titles.rental_terms}
            </Link>
            <Link href="/cancellation-policy" className="flex min-h-11 items-center text-white/80 underline-offset-4 hover:underline">
              {t.policies.titles.cancellation}
            </Link>
            <Link href="/privacy" className="flex min-h-11 items-center text-white/80 underline-offset-4 hover:underline">
              {t.policies.titles.privacy}
            </Link>
          </nav>
        </footer>
      </SiteChrome>
    </DatesProvider>
  );
}
