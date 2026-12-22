import { Suspense } from "react";
import { MapPin } from "lucide-react";
import Link from "next/link";
import { Aperture, BatteryCharging, Camera, Zap } from "lucide-react";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { JsonLd } from "@/components/site/JsonLd";
import { siteUrl } from "@/lib/booking/token";
import { business, whatsappLink } from "@/config/business";
import { CameraIcon } from "@/components/brand/Logo";
import { WhatsAppIcon } from "@/components/layout/icons";
import { ButtonLink } from "@/components/ui/Button";
import { HomeDatePanel } from "@/components/site/HomeDatePanel";
import { ShootTypeRow } from "@/components/site/ShootTypeRow";
import { GearGrid, GearGridSkeleton } from "@/components/site/GearGrid";
import { forChosenPlace, getCatalogue, getPlaces, getPublicSettings, rulesFor, type ProductDetail } from "@/lib/catalogue/data";
import { MAIN_PLACE } from "@/lib/catalogue/place";
import { placesHoursLabel } from "@/lib/catalogue/hours";
import { getFeatures } from "@/lib/features";
import { getPublishedReviews } from "@/lib/reviews-data";
import { Stars } from "@/components/site/Stars";

const categoryIcons: Record<string, typeof Camera> = {
  cameras: Camera,
  lenses: Aperture,
  "flash-and-lighting": Zap,
  "batteries-and-accessories": BatteryCharging,
};

export default async function Home() {
  const t = getMessages();
  const [catalogue, settings, places, features] = await Promise.all([getCatalogue(), getPublicSettings(), getPlaces(), getFeatures()]);
  const popular = catalogue.products.filter((p) => p.popular);

  const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const main = rulesFor(settings, MAIN_PLACE);
  const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const localBusiness = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: business.name,
    description: "Camera, lens and lighting rental in Moratuwa, Bambalapitiya and Galle, Sri Lanka.",
    url: siteUrl(),
    telephone: business.phoneE164,
    email: business.email,
    image: `${siteUrl()}/opengraph-image.png`,
    address: { "@type": "PostalAddress", addressLocality: "Moratuwa", addressCountry: "LK" },

    sameAs: [business.instagram, business.tiktok],
    // The main branch's hours (Moratuwa). Open 24 hours is written 00:00 to 23:59.
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: main.openDays.map((d) => dayNames[d - 1]),
        opens: main.allDay ? "00:00" : hm(main.opensAt),
        closes: main.allDay ? "23:59" : hm(main.closesAt),
      },
    ],
  };

  return (
    <>
      <JsonLd data={localBusiness} />
      {/* Hero: black, white text, the camera icon beside the title; the date panel never sits under the logo */}
      <section className="bg-black text-white">
        <div className="mx-auto grid max-w-content gap-5 px-4 pt-6 pb-6 sm:px-6 md:grid-cols-[1fr_420px] md:items-center md:gap-10 md:py-16">
          <div className="flex items-start justify-between gap-4 md:items-center md:justify-start md:gap-10">
            <div className="flex flex-col gap-2 md:order-2">
              <h1 className="text-[2rem] leading-[1.05] font-bold sm:text-5xl md:text-6xl">{t.home.heroTitle}</h1>
              <p className="max-w-[28ch] text-white/85 sm:text-lg">{t.home.heroLine}</p>
            </div>
            <CameraIcon size={64} className="mt-1 h-auto w-16 shrink-0 md:order-1 md:mt-0 md:w-36 lg:w-44" />
          </div>
          <HomeDatePanel />
        </div>
      </section>

      <div className="mx-auto flex max-w-content flex-col gap-10 px-4 py-8 sm:px-6 md:gap-14 md:py-12">
        <section aria-labelledby="h-categories" className="flex flex-col gap-3">
          <h2 id="h-categories" className="text-2xl font-bold">
            {t.home.categories}
          </h2>
          <ul className="grid auto-rows-fr grid-cols-2 gap-3 md:grid-cols-4">
            {catalogue.categories.map((c) => {
              const Icon = categoryIcons[c.slug] ?? Camera;
              return (
                <li key={c.slug}>
                  <Link
                    href={`/gear/${c.slug}`}
                    className="flex h-full min-h-24 flex-col justify-between gap-3 rounded-card border border-line bg-surface p-4 font-semibold outline-2 outline-transparent hover:outline-magenta"
                  >
                    <Icon aria-hidden className="size-7 text-ink" strokeWidth={1.75} />
                    <span className="leading-snug">{c.name}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="h-shooting" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 id="h-shooting" className="text-2xl font-bold">
              {t.home.shooting}
            </h2>
            {features.gear_finder && (
              <Link href="/finder" className="inline-flex min-h-11 items-center font-semibold text-magenta-dark underline underline-offset-4">
                {t.finder.navLink}
              </Link>
            )}
          </div>
          <ShootTypeRow />
        </section>

        {popular.length > 0 && (
          <Suspense fallback={<GearGridSkeleton count={4} />}>
            <Popular products={popular} />
          </Suspense>
        )}

        {features.reviews && <CustomerReviews />}

        <section aria-labelledby="h-how" className="flex flex-col gap-4">
          <h2 id="h-how" className="text-2xl font-bold">
            {t.home.howTitle}
          </h2>
          <ol className="grid gap-3 md:grid-cols-3">
            {t.home.how.map((step, i) => (
              <li key={step.title} className="flex gap-4 rounded-card border border-line bg-surface p-4">
                <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-black font-heading text-lg font-bold text-white">
                  {i + 1}
                </span>
                <div className="flex flex-col gap-1">
                  <h3 className="text-base font-semibold [font-stretch:100%]">{step.title}</h3>
                  <p className="text-muted">{fill(step.body, { deposit: features.deposits ? "yes" : "" })}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {features.deposits && (
          <section aria-labelledby="h-deposit" className="flex flex-col gap-2 rounded-card bg-magenta-tint p-5">
            <h2 id="h-deposit" className="text-2xl font-bold">
              {t.home.depositTitle}
            </h2>
            <p className="max-w-[65ch]">{t.home.depositBody}</p>
          </section>
        )}

        <section aria-labelledby="h-find" className="flex flex-col gap-3">
          <h2 id="h-find" className="text-2xl font-bold">
            {t.home.findUs}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-3">
            {places.map((p) => (
              <li key={p.slug} className="flex flex-col gap-1 rounded-card border border-line bg-surface p-4">
                <p className="flex items-center gap-2 font-semibold">
                  <MapPin aria-hidden className="size-5" />
                  {p.name}
                </p>
                {p.mapUrl && (
                  <a href={p.mapUrl} className="flex min-h-11 items-center font-medium underline underline-offset-4">
                    {t.home.mapLink}
                  </a>
                )}
              </li>
            ))}
          </ul>
          <p className="text-muted">
            {t.site.footerHours}: {placesHoursLabel((slug) => rulesFor(settings, slug), await getPlaces(), t)}
          </p>
          <p>{t.home.whatsappLine}</p>
          <ButtonLink href={whatsappLink()} variant="secondary" className="self-start">
            <WhatsAppIcon className="size-5" />
            {t.site.messageUs}
          </ButtonLink>
        </section>
      </div>
    </>
  );
}

/** Popular gear kept at the chosen place; hidden when that place has none. */
async function Popular({ products }: { products: ProductDetail[] }) {
  const t = getMessages();
  const here = await forChosenPlace(products);
  if (!here.length) return null;
  return (
    <section aria-labelledby="h-popular" className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <h2 id="h-popular" className="text-2xl font-bold">
          {t.home.popular}
        </h2>
        <Link href="/gear" className="flex min-h-11 items-center font-medium underline underline-offset-4">
          {t.home.seeAll}
        </Link>
      </div>
      <GearGrid products={here} limit={8} />
    </section>
  );
}

/** Published reviews only (the owner approves each one). Nothing at all until there is one. */
async function CustomerReviews() {
  const t = getMessages().reviews;
  const reviews = await getPublishedReviews();
  if (!reviews.length) return null;
  return (
    <section aria-labelledby="h-reviews" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="h-reviews" className="text-2xl font-bold">
          {t.homeTitle}
        </h2>
        <p className="text-sm text-muted">{t.homeNote}</p>
      </div>
      <ul className="grid gap-3 md:grid-cols-3">
        {reviews.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
            <Stars rating={r.rating} label={fill(t.outOf, { n: r.rating })} />
            {r.body && <p className="break-words whitespace-pre-line">{r.body}</p>}
            <p className="mt-auto text-sm text-muted">
              <span className="font-semibold text-ink">{r.name}</span> · {r.month}
              {r.gear && <span className="block">{r.gear}</span>}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
