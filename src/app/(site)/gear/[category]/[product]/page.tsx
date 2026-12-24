import { Suspense } from "react";
import { WhatsAppIcon } from "@/components/layout/icons";
import type { Metadata } from "next";
import { JsonLd } from "@/components/site/JsonLd";
import { siteUrl } from "@/lib/booking/token";
import { notFound } from "next/navigation";
import { CircleCheck, CircleX } from "lucide-react";
import { getMessages } from "@/i18n";
import { fill, plural } from "@/i18n/fill";
import { whatsappLink } from "@/config/business";
import { formatRs, colomboDateKey } from "@/lib/format";
import { addDays, shortDayLabel } from "@/lib/dates";
import { clockLabel } from "@/lib/catalogue/hours";
import { getAvailability, getBusyDays, getCatalogue, getChosenDates, getPublicSettings, priceFor, type ProductDetail } from "@/lib/catalogue/data";
import { FoldBox } from "@/components/ui/FoldBox";
import { ActionBar } from "@/components/layout/BottomNav";
import { PriceLines } from "@/components/booking/PriceLines";
import { AddToBooking } from "@/components/site/AddToBooking";
import { ProductTopBar } from "@/components/site/ProductTopBar";
import { ProductGallery } from "@/components/site/ProductGallery";
import { ProductDatesButton, ProductDatesLine } from "@/components/site/ProductDateActions";
import { GearGrid, GearGridSkeleton, nextFreeLabel, productHref } from "@/components/site/GearGrid";
import { FreeAlert } from "@/components/site/FreeAlert";
import { getFeatures } from "@/lib/features";
import { getChosenPlace } from "@/lib/catalogue/data";

async function findProduct(category: string, slug: string): Promise<{ product: ProductDetail; all: ProductDetail[] } | null> {
  const { products } = await getCatalogue();
  const product = products.find((p) => p.slug === slug && p.categorySlug === category);
  return product ? { product, all: products } : null;
}

export async function generateStaticParams() {
  const { products } = await getCatalogue();
  return products.map((p) => ({ category: p.categorySlug, product: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/gear/[category]/[product]">): Promise<Metadata> {
  const { category, product } = await params;
  const found = await findProduct(category, product);
  if (!found) return {};
  const p = found.product;
  const t = getMessages();
  return {
    title: p.name,
    description: `${p.summary ?? p.name}. ${fill(t.product.priceDay, { price: formatRs(p.dailyPrice) })}.`,
    openGraph: {
      title: `${p.name}, ${fill(t.product.priceDay, { price: formatRs(p.dailyPrice) })}`,
      description: p.summary ?? undefined,
      images: p.images[0] ? [{ url: p.images[0].src, width: 960, height: Math.round((960 * p.images[0].height) / p.images[0].width) }] : undefined,
    },
  };
}

/** Who took the photo and its licence, for photos from free libraries. */
function PhotoCredits({ images }: { images: ProductDetail["images"] }) {
  const t = getMessages().product.credit;
  const credits = images.flatMap((i) => (i.credit ? [i.credit] : []));
  if (!credits.length) return null;
  const link = "underline underline-offset-2";
  return (
    <ul className="-mt-4 flex flex-col gap-1 text-sm text-muted">
      {credits.map((c) => (
        <li key={c.source} className="break-words">
          {t.photo}{" "}
          <a href={c.source} target="_blank" rel="noopener noreferrer" className={link}>
            {c.creator || t.source}
          </a>
          ,{" "}
          {c.licenceUrl ? (
            <a href={c.licenceUrl} target="_blank" rel="license noopener noreferrer" className={link}>
              {c.licence}
            </a>
          ) : (
            c.licence
          )}
          .{c.edited && ` ${/by-sa/i.test(c.licence) ? t.editedSame : t.edited}`}
        </li>
      ))}
    </ul>
  );
}

/** Lenses and bodies with the same mount, plus anything the owner linked by hand. */
function worksWith(p: ProductDetail, all: ProductDetail[]): ProductDetail[] {
  const linked = new Set(p.worksWith);
  const byMount = (x: ProductDetail) =>
    p.mount && x.mount === p.mount && ((p.categorySlug === "cameras" && x.categorySlug === "lenses") || (p.categorySlug === "lenses" && x.categorySlug === "cameras"));
  return all.filter((x) => x.id !== p.id && (linked.has(x.id) || x.worksWith.includes(p.id) || byMount(x))).slice(0, 8);
}

export default function ProductPage({ params }: PageProps<"/gear/[category]/[product]">) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductContent params={params} />
    </Suspense>
  );
}

function ProductSkeleton() {
  return (
    <div className="mx-auto flex max-w-content flex-col gap-6 px-4 pt-14 pb-10 sm:px-6 md:pt-20" aria-hidden>
      <div className="aspect-[4/3] w-full animate-pulse rounded-card bg-off-white motion-reduce:animate-none md:w-[60%]" />
      <div className="h-8 w-2/3 rounded bg-line" />
      <div className="h-5 w-1/2 rounded bg-line" />
    </div>
  );
}

async function ProductContent({ params }: { params: PageProps<"/gear/[category]/[product]">["params"] }) {
  const { category, product: slug } = await params;
  const found = await findProduct(category, slug);
  if (!found) notFound();
  const { product: p, all } = found;
  const t = getMessages();
  const matches = worksWith(p, all);
  const specs = Object.entries(p.specs);

  const productLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    ...(p.summary ? { description: p.summary } : {}),
    ...(p.brandName ? { brand: { "@type": "Brand", name: p.brandName } } : {}),
    ...(p.images[0] ? { image: p.images.map((i) => i.src) } : {}),
    category: p.categoryName,
    offers: {
      "@type": "Offer",
      url: `${siteUrl()}/gear/${p.categorySlug}/${p.slug}`,
      priceCurrency: "LKR",
      price: p.dailyPrice,
      priceSpecification: { "@type": "UnitPriceSpecification", price: p.dailyPrice, priceCurrency: "LKR", unitCode: "DAY", referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: "DAY" } },
      businessFunction: "http://purl.org/goodrelations/v1#LeaseOut",
      seller: { "@type": "LocalBusiness", name: "Camera For You" },
    },
  };

  return (
    <div className="mx-auto flex max-w-content flex-col gap-6 px-4 pt-2 pb-10 sm:px-6 md:pt-6">
      {!p.isDemo && <JsonLd data={productLd} />}
      <ProductTopBar productId={p.id} name={p.name} backHref={`/gear/${p.categorySlug}`} backLabel={p.categoryName} />

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_400px] md:gap-10">
        <div className="flex min-w-0 flex-col gap-6">
          <ProductGallery images={p.images} name={p.name} demo={p.isDemo ? t.common.demo : undefined} />
          <PhotoCredits images={p.images} />
        </div>

        {/* Name, price and booking panel: beside the photos on computers, under them on phones */}
        <aside className="md:row-span-2">
          <div className="flex flex-col gap-4 md:sticky md:top-20">
            <div className="flex flex-col gap-1">
              <h1 className="text-3xl leading-tight font-bold">{p.name}</h1>
              {p.summary && <p className="text-lg text-muted">{p.summary}</p>}
              <p className="mt-1 text-xl tabular">
                <span className="font-semibold">{formatRs(p.dailyPrice)}</span> <span className="text-base text-muted">{t.common.perDay}</span>
              </p>
            </div>
            <div className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4">
              <Suspense fallback={<div className="h-48 animate-pulse rounded-card bg-off-white motion-reduce:animate-none" aria-hidden />}>
                <BookingPanel product={p} />
              </Suspense>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-8">
          <Suspense fallback={null}>
            <Similar product={p} all={all} />
          </Suspense>
          {p.isDemo && <p className="rounded-card border border-line bg-off-white p-3 text-sm">{t.site.demoNotice}</p>}
          {p.description && <p className="max-w-[65ch] whitespace-pre-line">{p.description}</p>}

          {p.shootTypes.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-xl font-bold">{t.product.shootTypes}</h2>
              <ul className="flex flex-wrap gap-2">
                {p.shootTypes.map((s) => (
                  <li key={s} className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium">
                    {t.shootTypes[s as keyof typeof t.shootTypes] ?? s}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {p.inBox.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-xl font-bold">{t.product.inBox}</h2>
              <ul className="list-disc pl-5">
                {p.inBox.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </section>
          )}

          {specs.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-xl font-bold">{t.product.specs}</h2>
              <dl className="divide-y divide-line rounded-card border border-line bg-surface">
                {specs.slice(0, 6).map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-3 py-2.5">
                    <dt className="text-muted">{k}</dt>
                    <dd className="font-medium break-words">{v}</dd>
                  </div>
                ))}
              </dl>
              {specs.length > 6 && (
                <FoldBox title={t.product.allSpecs}>
                  <dl className="-m-4 divide-y divide-line">
                    {specs.slice(6).map(([k, v]) => (
                      <div key={k} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-3 py-2.5">
                        <dt className="text-muted">{k}</dt>
                        <dd className="font-medium break-words">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </FoldBox>
              )}
            </section>
          )}

          {matches.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-xl font-bold">{t.product.worksWith}</h2>
              <Suspense fallback={<GearGridSkeleton count={2} />}>
                <GearGrid products={matches} className="md:grid-cols-3" />
              </Suspense>
            </section>
          )}

          {(p.damageInfo || p.replacementValue) && (
            <FoldBox title={t.product.damage}>
              <div className="flex flex-col gap-2">
                {p.replacementValue ? <p className="font-medium tabular">{fill(t.product.replacement, { value: formatRs(p.replacementValue) })}</p> : null}
                {p.damageInfo && <p className="whitespace-pre-line">{p.damageInfo}</p>}
              </div>
            </FoldBox>
          )}
        </div>
      </div>
    </div>
  );
}

/** Free gear of the same kind, when this one is not free on the chosen dates. */
async function Similar({ product: p, all }: { product: ProductDetail; all: ProductDetail[] }) {
  const dates = await getChosenDates();
  if (!dates) return null;
  const availability = await getAvailability(dates);
  const isFree = (id: string) => (availability.get(id)?.freeUnits ?? 0) > 0;
  if (isFree(p.id)) return null;
  const similar = all.filter((x) => x.id !== p.id && x.categorySlug === p.categorySlug && isFree(x.id)).slice(0, 3);
  if (!similar.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">{getMessages().product.similar}</h2>
      <GearGrid products={similar} className="md:grid-cols-3" />
    </section>
  );
}

async function BookingPanel({ product: p }: { product: ProductDetail }) {
  const t = getMessages();
  const [dates, settings] = await Promise.all([getChosenDates(), getPublicSettings()]);
  const today = colomboDateKey(new Date());
  const busyDays = await getBusyDays(p.id, today, addDays(today, settings.rules.maxDaysAhead));
  const pageUrl = `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}${productHref(p)}`;
  // Deposits switched off (Settings → Features on or off): no deposit line and no deposit note.
  const showDeposit = (await getFeatures()).deposits && p.deposit > 0;
  const deposit = showDeposit ? [{ label: t.product.deposit, amount: p.deposit }] : [];

  if (!dates) {
    return (
      <>
        <p className="text-muted">{t.availability.chooseDates}</p>
        {showDeposit && (
          <>
            <PriceLines lines={deposit} />
            <p className="text-sm text-muted">{t.product.depositNote}</p>
          </>
        )}
        <div className="hidden md:block">
          <ProductDatesButton productName={p.name} busyDays={busyDays} label={t.product.chooseDates} variant="primary" size="lg" />
        </div>
        <a href={whatsappLink(fill(t.product.whatsappMessage, { name: p.name }))} className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
          <WhatsAppIcon className="size-5" />
          {t.product.askWhatsApp}
        </a>
        <ActionBar>
          <p className="min-w-0 flex-1 tabular">
            <span className="block font-semibold">{formatRs(p.dailyPrice)}</span>
            <span className="text-sm text-muted">{t.common.perDay}</span>
          </p>
          <ProductDatesButton productName={p.name} busyDays={busyDays} label={t.product.chooseDates} variant="primary" size="lg" className="w-auto flex-[1.4]" />
        </ActionBar>
      </>
    );
  }

  const availability = await getAvailability(dates);
  const a = availability.get(p.id);
  const free = (a?.freeUnits ?? 0) > 0;
  const price = priceFor(p, dates, settings);
  const daysLabel = plural(t.common.days, price.days);
  const fromText = `${shortDayLabel(dates.start)} ${clockLabel(dates.pickupMinutes)}`;
  const toText = `${shortDayLabel(dates.end)} ${clockLabel(dates.returnMinutes)}`;
  const message = fill(t.product.whatsappMessageDates, {
    name: p.name,
    from: fromText,
    to: toText,
    days: daysLabel,
    link: pageUrl,
  });

  return (
    <>
      {free ? (
        <p className="flex items-center gap-2 font-semibold text-success">
          <CircleCheck aria-hidden className="size-5" />
          {t.product.freeOnDates}
        </p>
      ) : (
        <div className="flex flex-col gap-1">
          <p className="flex items-center gap-2 font-semibold text-danger">
            <CircleX aria-hidden className="size-5" />
            {t.product.notFreeOnDates}
          </p>
          <p className="text-muted">{nextFreeLabel(a)}</p>
          {(await getFeatures()).free_alerts && (
            <div className="mt-2">
              <FreeAlert productId={p.id} item={p.name} from={fromText} to={toText} place={(await getChosenPlace()).name} />
            </div>
          )}
        </div>
      )}
      <ProductDatesLine productName={p.name} busyDays={busyDays} from={fromText} to={toText} />
      {free && (
        <>
          <PriceLines lines={[{ label: fill(t.product.rental, { days: daysLabel }), amount: price.total }, ...deposit]} />
          {price.cappedAtDays ? (
            <p className="text-sm text-muted">{fill(t.product.cappedNote, { days: price.cappedAtDays })}</p>
          ) : price.discountPercent > 0 ? (
            <p className="text-sm text-muted">{fill(t.product.discountNote, { percent: price.discountPercent })}</p>
          ) : null}
          {showDeposit && <p className="text-sm text-muted">{t.product.depositNote}</p>}
          <div className="hidden md:block">
            <AddToBooking productId={p.id} />
          </div>
        </>
      )}
      <a href={whatsappLink(free ? message : fill(t.product.whatsappMessage, { name: p.name }))} className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
        <WhatsAppIcon className="size-5" />
        {t.product.askWhatsApp}
      </a>
      <ActionBar>
        {free ? (
          <>
            <p className="min-w-0 flex-1 tabular">
              <span className="block font-semibold">{formatRs(price.total)}</span>
              <span className="text-sm text-muted">{daysLabel}</span>
            </p>
            <AddToBooking productId={p.id} className="w-auto flex-[1.4]" />
          </>
        ) : (
          <ProductDatesButton productName={p.name} busyDays={busyDays} label={t.product.changeDates} variant="primary" size="lg" />
        )}
      </ActionBar>
    </>
  );
}
