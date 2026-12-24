import { Suspense } from "react";
import { WhatsAppIcon } from "@/components/layout/icons";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CircleCheck, CircleX } from "lucide-react";
import { BackLink } from "@/components/layout/trail";
import { getMessages } from "@/i18n";
import { fill, plural } from "@/i18n/fill";
import { whatsappLink } from "@/config/business";
import { formatRs } from "@/lib/format";
import { rentalPrice } from "@/lib/pricing";
import { chargedDays } from "@/lib/rental-days";
import { pickupAt, returnAt } from "@/lib/catalogue/dates";
import { shortDayLabel } from "@/lib/dates";
import { clockLabel } from "@/lib/catalogue/hours";
import { getAvailability, getChosenDates, getPublicSettings } from "@/lib/catalogue/data";
import { getKits, kitFree, kitItemsDaily, type Kit } from "@/lib/catalogue/kits";
import { getFeatures } from "@/lib/features";
import { kitLineId } from "@/lib/booking/cart";
import { ActionBar } from "@/components/layout/BottomNav";
import { PriceLines } from "@/components/booking/PriceLines";
import { AddToBooking } from "@/components/site/AddToBooking";
import { ProductDatesButton, ProductDatesLine } from "@/components/site/ProductDateActions";
import { KitContentsList, KitPhotos, kitContents } from "@/components/site/KitParts";

async function findKit(slug: string): Promise<Kit | null> {
  const [features, kits] = await Promise.all([getFeatures(), getKits()]);
  if (!features.kits) return null;
  return kits.find((k) => k.slug === slug) ?? null;
}

export async function generateStaticParams() {
  const [features, kits] = await Promise.all([getFeatures(), getKits()]);
  const list = features.kits ? kits.map((k) => ({ kit: k.slug })) : [];
  // At least one entry is needed to build the page; "none" simply shows "not found".
  return list.length ? list : [{ kit: "none" }];
}

export async function generateMetadata({ params }: PageProps<"/kits/[kit]">): Promise<Metadata> {
  const kit = await findKit((await params).kit);
  if (!kit) return {};
  const t = getMessages();
  return { title: kit.name, description: `${kitContents(kit)}. ${fill(t.product.priceDay, { price: formatRs(kit.dailyPrice) })}.` };
}

export default function KitPage({ params }: PageProps<"/kits/[kit]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-content px-4" aria-hidden />}>
      <KitContent params={params} />
    </Suspense>
  );
}

async function KitContent({ params }: { params: PageProps<"/kits/[kit]">["params"] }) {
  const kit = await findKit((await params).kit);
  if (!kit) notFound();
  const t = getMessages();
  const saves = kitItemsDaily(kit) - kit.dailyPrice;
  return (
    <div className="mx-auto flex max-w-content flex-col gap-6 px-4 pt-2 pb-10 sm:px-6 md:pt-6">
      <BackLink href="/kits" label={t.kits.title} className="self-start hover:bg-hover" />
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_400px] md:grid-rows-[auto_1fr] md:gap-x-10">
        <div className="flex min-w-0 flex-col gap-6">
          <KitPhotos kit={kit} size="lg" />
        </div>
        <div className="flex min-w-0 flex-col gap-6 max-md:order-3">
          {kit.isDemo && <p className="rounded-card border border-line bg-off-white p-3 text-sm">{t.site.demoNotice}</p>}
          {kit.description && <p className="max-w-[65ch] whitespace-pre-line">{kit.description}</p>}
          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-bold">{t.kits.inside}</h2>
            <p className="text-sm text-muted">{t.kits.allOrNothing}</p>
            <KitContentsList kit={kit} />
          </section>
        </div>
        <aside className="md:col-start-2 md:row-span-2 md:row-start-1">
          <div className="flex flex-col gap-4 md:sticky md:top-20">
            <div className="flex flex-col gap-1">
              <h1 className="text-3xl leading-tight font-bold">{kit.name}</h1>
              <p className="mt-1 text-xl tabular">
                <span className="font-semibold">{formatRs(kit.dailyPrice)}</span> <span className="text-base text-muted">{t.common.perDay}</span>
              </p>
              {saves > 0 && <p className="text-muted tabular">{fill(t.kits.saves, { amount: formatRs(saves) })}</p>}
            </div>
            <div className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4">
              <Suspense fallback={<div className="h-48 animate-pulse rounded-card bg-off-white motion-reduce:animate-none" aria-hidden />}>
                <KitBookingPanel kit={kit} />
              </Suspense>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

async function KitBookingPanel({ kit }: { kit: Kit }) {
  const t = getMessages();
  const [dates, settings] = await Promise.all([getChosenDates(), getPublicSettings()]);
  // Deposits switched off (Settings → Features on or off): no deposit line and no deposit note.
  const showDeposit = (await getFeatures()).deposits && kit.deposit > 0;
  const deposit = showDeposit ? [{ label: t.product.deposit, amount: kit.deposit }] : [];
  const ask = (
    <a href={whatsappLink(fill(t.product.whatsappMessage, { name: kit.name }))} className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
      <WhatsAppIcon className="size-5" />
      {t.product.askWhatsApp}
    </a>
  );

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
          <ProductDatesButton productName={kit.name} busyDays={[]} label={t.product.chooseDates} variant="primary" size="lg" />
        </div>
        {ask}
        <ActionBar>
          <p className="min-w-0 flex-1 tabular">
            <span className="block font-semibold">{formatRs(kit.dailyPrice)}</span>
            <span className="text-sm text-muted">{t.common.perDay}</span>
          </p>
          <ProductDatesButton productName={kit.name} busyDays={[]} label={t.product.chooseDates} variant="primary" size="lg" className="w-auto flex-[1.4]" />
        </ActionBar>
      </>
    );
  }

  const availability = await getAvailability(dates);
  const free = kitFree(kit, availability) > 0;
  const short = kit.items.filter((i) => (availability.get(i.product.id)?.freeUnits ?? 0) < i.qty).map((i) => i.product.name);
  const days = chargedDays(pickupAt(dates), returnAt(dates), settings.graceHours);
  const price = rentalPrice(kit.dailyPrice, days, kit.discountTiers ?? settings.discounts);
  const daysLabel = plural(t.common.days, days);
  const fromText = `${shortDayLabel(dates.start)} ${clockLabel(dates.pickupMinutes)}`;
  const toText = `${shortDayLabel(dates.end)} ${clockLabel(dates.returnMinutes)}`;

  return (
    <>
      {free ? (
        <p className="flex items-center gap-2 font-semibold text-success">
          <CircleCheck aria-hidden className="size-5" />
          {t.kits.free}
        </p>
      ) : (
        <div className="flex flex-col gap-1">
          <p className="flex items-center gap-2 font-semibold text-danger">
            <CircleX aria-hidden className="size-5" />
            {t.kits.notFree}
          </p>
          <p className="text-muted">{fill(t.kits.shortOf, { items: short.join(", ") })}</p>
        </div>
      )}
      <ProductDatesLine productName={kit.name} busyDays={[]} from={fromText} to={toText} />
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
            <AddToBooking productId={kitLineId(kit.id)} />
          </div>
        </>
      )}
      {ask}
      <ActionBar>
        {free ? (
          <>
            <p className="min-w-0 flex-1 tabular">
              <span className="block font-semibold">{formatRs(price.total)}</span>
              <span className="text-sm text-muted">{daysLabel}</span>
            </p>
            <AddToBooking productId={kitLineId(kit.id)} className="w-auto flex-[1.4]" />
          </>
        ) : (
          <ProductDatesButton productName={kit.name} busyDays={[]} label={t.product.changeDates} variant="primary" size="lg" />
        )}
      </ActionBar>
    </>
  );
}
