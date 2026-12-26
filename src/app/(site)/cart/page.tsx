import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CircleAlert, CircleX, Plus, ShoppingBag } from "lucide-react";
import { getMessages } from "@/i18n";
import { fill, plural } from "@/i18n/fill";
import { formatRs } from "@/lib/format";
import { getAvailability, getCatalogue, getChosenDates } from "@/lib/catalogue/data";
import { getBookingSettings, getCartLines, quoteCart, type QuoteLine } from "@/lib/booking/quote";
import { ActionBar } from "@/components/layout/BottomNav";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { MoneySummary } from "@/components/booking/MoneySummary";
import { DateBar } from "@/components/site/DateBar";
import { nextFreeLabel, productHref } from "@/components/site/GearGrid";
import { AddButton, CartQty, SwapButton } from "@/components/site/CartControls";
import { ProductDatesButton } from "@/components/site/ProductDateActions";
import { getFeatures } from "@/lib/features";
import { getKits, type Kit } from "@/lib/catalogue/kits";
import { isKitLine, kitLineId } from "@/lib/booking/cart";
import { kitContents, kitHref } from "@/components/site/KitParts";
import { CancelStarted } from "@/components/site/CancelStarted";
import { CouponBox } from "@/components/site/CouponBox";
import { FoldedBookings, MyBookings } from "@/components/site/MyBookings";
import { BookingsSkeleton } from "@/components/site/BookingsSkeleton";
import { myBookings, type MyBooking } from "@/lib/booking/my-bookings";
import { quoteBreakdown } from "@/lib/booking/breakdown";

export const metadata: Metadata = { title: getMessages().cart.title, robots: { index: false } };

export default function CartPage() {
  return (
    <Suspense fallback={<BookingsSkeleton />}>
      <Cart />
    </Suspense>
  );
}

async function Cart() {
  const t = getMessages();
  const [lines, dates, catalogue, features, placed] = await Promise.all([getCartLines(), getChosenDates(), getCatalogue(), getFeatures(), myBookings()]);
  const placedCount = placed.current.length + placed.past.length;
  const byId = new Map(catalogue.products.map((p) => [p.id, p]));
  const kits = features.kits && lines.some(isKitLine) ? await getKits() : [];
  const kitByLine = new Map(kits.map((k) => [kitLineId(k.id), k]));
  const known = lines.filter((l) => byId.has(l.id) || kitByLine.has(l.id));

  if (!known.length) {
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-4 pb-10 sm:px-6 min-[768px]:max-w-content md:gap-6 md:pt-8">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-3xl font-bold">{placedCount ? t.cart.placed.title : t.cart.title}</h1>
          {/* Tablets and computers: beside the heading, so a long list never pushes it down. */}
          {placedCount > 0 && (
            <div className="hidden shrink-0 min-[768px]:block">
              <ButtonLink href="/gear">
                <Plus aria-hidden className="size-5" />
                {t.cart.newBooking}
              </ButtonLink>
            </div>
          )}
        </div>
        {placedCount ? (
          <>
            <MyBookings {...placed} />
            <div className="flex flex-col min-[768px]:hidden">
              <ButtonLink href="/gear" size="lg">
                {t.cart.newBooking}
              </ButtonLink>
            </div>
          </>
        ) : (
          <>
            <EmptyState Icon={ShoppingBag} text={t.cart.empty}>
              <ButtonLink href="/gear">{t.cart.browse}</ButtonLink>
            </EmptyState>
            <p className="text-sm text-muted">{t.cart.placed.otherPhone}</p>
          </>
        )}
      </div>
    );
  }

  if (!dates) {
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-4 pb-10 sm:px-6 min-[768px]:max-w-content md:gap-6 md:pt-8">
        <h1 className="text-3xl font-bold">{t.cart.title}</h1>
        <SeePlaced count={placedCount} />
        {placedCount > 0 && <h2 className="text-xl font-bold">{t.cart.placed.choosing}</h2>}
        <p className="text-muted">{t.cart.chooseDates}</p>
        <ul className="grid gap-3 min-[768px]:grid-cols-2">
          {known.map((l) => {
            const k = kitByLine.get(l.id);
            if (k)
              return (
                <li key={l.id} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-3">
                  <KitLineHead kit={k} />
                  <CartQty id={l.id} name={k.name} qty={l.qty} />
                </li>
              );
            const p = byId.get(l.id)!;
            return (
              <li key={l.id} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-3">
                <LineHead product={p} />
                <CartQty id={p.id} name={p.name} qty={l.qty} />
              </li>
            );
          })}
        </ul>
        <AddMore others={placedCount > 0} />
        <div className="hidden max-w-80 md:block">
          <ProductDatesButton productName="" busyDays={[]} label={t.product.chooseDates} variant="primary" size="lg" />
        </div>
        <ActionBar>
          <ProductDatesButton productName="" busyDays={[]} label={t.product.chooseDates} variant="primary" size="lg" />
        </ActionBar>
        <Placed placed={placed} />
      </div>
    );
  }

  const settings = await getBookingSettings();
  const quote = await quoteCart(known, dates, settings);
  const inCart = new Set(known.map((l) => l.id));
  const free = await getAvailability(dates);

  // A free replacement in the same category, closest in price.
  const swapFor = (line: QuoteLine) =>
    catalogue.products
      .filter((p) => p.categorySlug === line.product.categorySlug && !inCart.has(p.id) && (free.get(p.id)?.freeUnits ?? 0) >= line.qty)
      .sort((a, b) => Math.abs(a.dailyPrice - line.product.dailyPrice) - Math.abs(b.dailyPrice - line.product.dailyPrice))[0];

  // Memory card / spare battery: suggested only when the booking has a camera and none of its matching extras.
  const extras = quote.lines
    .filter((l) => l.product.categorySlug === "cameras")
    .flatMap((l) => l.product.worksWith)
    .map((id) => byId.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p && p.categorySlug === "batteries-and-accessories"));
  const hasExtra = extras.some((p) => inCart.has(p.id));
  const suggestions = hasExtra ? [] : [...new Map(extras.filter((p) => (free.get(p.id)?.freeUnits ?? 0) > 0).map((p) => [p.id, p])).values()].slice(0, 2);
  const daysLabel = plural(t.common.days, quote.days);
  // In the place of the Continue button, so nobody looks for it.
  const fixFirst = (
    <p className="flex items-start gap-2 font-medium text-danger">
      <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
      {t.cart.fixFirst}
    </p>
  );

  return (
    <>
      <DateBar />
      {/* Phone: one column. Tablet and computer: gear on the left, the price and Continue always in view on the right. */}
      <div className="mx-auto grid w-full max-w-xl items-start gap-4 px-4 pt-4 pb-10 sm:px-6 min-[768px]:max-w-content min-[768px]:grid-cols-[minmax(0,1fr)_320px] md:grid-cols-[minmax(0,1fr)_400px] md:gap-x-8 md:gap-y-6 md:pt-8">
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <div className="flex flex-col gap-1">
            <h1 className="text-3xl font-bold">{t.cart.title}</h1>
            <SeePlaced count={placedCount} />
            {placedCount > 0 && <h2 className="text-xl font-bold">{t.cart.placed.choosing}</h2>}
            <p className="text-sm text-muted">{t.cart.oneDates}</p>
          </div>
          <ul className="flex flex-col gap-3">
            {quote.lines.map((line) => {
              const swap = line.ok ? null : swapFor(line);
              const swapPrice = swap ? swap.dailyPrice : 0;
              return (
                <li key={line.product.id} className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3">
                  <LineHead product={line.product}>{line.ok && <LinePrice total={line.lineTotal} each={line.price.total} qty={line.qty} days={daysLabel} />}</LineHead>
                  {!line.ok && (
                    <div className="flex flex-col gap-1">
                      <p className="flex items-center gap-2 font-semibold text-danger">
                        <CircleX aria-hidden className="size-5 shrink-0" />
                        {line.freeUnits > 0 ? fill(t.cart.notEnough, { n: line.freeUnits }) : t.cart.notFree}
                      </p>
                      {line.freeUnits === 0 && <p className="text-sm text-muted">{nextFreeLabel({ freeUnits: 0, nextFree: line.nextFree })}</p>}
                    </div>
                  )}
                  <CartQty id={line.product.id} name={line.product.name} qty={line.qty} />
                  {swap && (
                    <SwapButton
                      from={line.product.id}
                      to={swap.id}
                      label={fill(t.cart.swap, { name: swap.name })}
                      note={fill(t.cart.swapNote, { price: formatRs(swapPrice * quote.days), days: daysLabel })}
                    />
                  )}
                </li>
              );
            })}
            {quote.kits.map((line) => (
              <li key={line.kit.id} className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3">
                <KitLineHead kit={line.kit}>{line.ok && <LinePrice total={line.lineTotal} each={line.price.total} qty={line.qty} days={daysLabel} />}</KitLineHead>
                {!line.ok && (
                  <div className="flex flex-col gap-1">
                    <p className="flex items-center gap-2 font-semibold text-danger">
                      <CircleX aria-hidden className="size-5 shrink-0" />
                      {t.cart.notFree}
                    </p>
                    {line.shortOf && <p className="text-sm text-muted">{fill(t.kits.shortOf, { items: line.shortOf })}</p>}
                  </div>
                )}
                <CartQty id={kitLineId(line.kit.id)} name={line.kit.name} qty={line.qty} />
              </li>
            ))}
          </ul>
          <AddMore others={placedCount > 0} />
          {suggestions.length > 0 && (
            <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4" aria-labelledby="cart-suggest">
              <h2 id="cart-suggest" className="font-semibold">
                {t.cart.suggestTitle}
              </h2>
              <ul className="flex flex-col">
                {suggestions.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-1">
                    <Link href={productHref(p)} className="flex min-h-11 min-w-0 flex-col justify-center underline-offset-4 hover:underline">
                      <span>{p.name}</span>
                      <span className="text-sm text-muted tabular">{fill(t.product.priceDay, { price: formatRs(p.dailyPrice) })}</span>
                    </Link>
                    <AddButton id={p.id} name={p.name} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4 min-[768px]:sticky min-[768px]:top-20">
          <h2 className="font-semibold">{t.cart.summary}</h2>
          {(quote.allFree || quote.rentalFee > 0) && (<MoneySummary
            days={quote.days}
            rentalFee={quote.rentalFee}
            discount={quote.discount}
            advance={quote.advance}
            advancePercent={settings.advance.percent}
            depositTotal={quote.depositTotal}
            coupon={quote.coupon}
            breakdown={quoteBreakdown(quote)}
            choosing={!settings.advanceOn}
          />)}
          {!quote.allFree && <p className="text-sm text-muted">{t.cart.notCounted}</p>}
          {features.coupons && (
            <CouponBox
              applied={quote.coupon ? fill(t.cart.couponApplied, { code: quote.coupon.code, amount: formatRs(quote.coupon.amount), deposit: quote.depositTotal }) : null}
              note={quote.couponNote ? fill(t.cart.couponKept[quote.couponNote.kept], { code: quote.couponNote.code }) : null}
              problem={quote.couponProblem ? fill(t.cart.couponProblems[quote.couponProblem.reason], { code: quote.couponProblem.code }) : null}
            />
          )}
          <div className="hidden md:block">
            {!quote.allFree && fixFirst}
            {quote.allFree && (
              <ButtonLink href="/checkout" size="lg">
                {t.cart.continue}
              </ButtonLink>
            )}
          </div>
        </aside>
        <div className="min-w-0 empty:hidden">
          <Placed placed={placed} />
        </div>
      </div>
      {!quote.allFree && <ActionBar>{fixFirst}</ActionBar>}
      {quote.allFree && (
        <ActionBar>
          <p className="min-w-0 flex-1 tabular">
            <span className="block font-semibold">{formatRs(quote.rentalFee)}</span>
            <span className="text-sm text-muted">{daysLabel}</span>
          </p>
          <ButtonLink href="/checkout" size="lg" className="w-auto flex-[1.4]">
            {t.cart.continue}
          </ButtonLink>
        </ActionBar>
      )}
    </>
  );
}

/** Bookings already sent, folded below the gear still being chosen. */
function Placed({ placed }: { placed: { current: MyBooking[]; past: MyBooking[]; byNumber: boolean } }) {
  if (!placed.current.length && !placed.past.length) return null;
  return (
    <section id="placed" aria-label={getMessages().cart.placed.title} className="min-w-0 scroll-mt-32 border-t border-line pt-6">
      <FoldedBookings {...placed} />
    </section>
  );
}

/** With gear still being chosen on top, a short way down to the bookings already sent. */
function SeePlaced({ count }: { count: number }) {
  if (!count) return null;
  return (
    <a href="#placed" className="flex min-h-11 items-center self-start font-medium underline underline-offset-4">
      {plural(getMessages().cart.placed.see, count)}
    </a>
  );
}

/** Add more gear, or stop altogether. */
function AddMore({ others }: { others: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-2 sm:justify-start sm:gap-x-4">
      <ButtonLink href="/gear" variant="secondary" className="max-sm:grow max-sm:px-3">
        <Plus aria-hidden className="size-5" />
        {getMessages().cart.addMore}
      </ButtonLink>
      <CancelStarted others={others} />
    </div>
  );
}

/** What this line costs for the chosen dates, under its name. */
function LinePrice({ total, each, qty, days }: { total: number; each: number; qty: number; days: string }) {
  return (
    <span className="tabular">
      <span className="font-semibold">{formatRs(total)}</span>{" "}
      <span className="text-sm text-muted">
        {days}
        {qty > 1 && `, ${fill(getMessages().cart.perUnit, { price: formatRs(each) })}`}
      </span>
    </span>
  );
}

function LineHead({ product: p, children }: { children?: React.ReactNode; product: { name: string; summary: string | null; images: { src: string; srcSet: string; alt: string }[]; categorySlug: string; slug: string } }) {
  const img = p.images[0];
  return (
    <Link href={productHref(p)} className="flex items-center gap-3">
      <span className="flex aspect-[4/3] w-20 shrink-0 items-center justify-center overflow-hidden rounded bg-off-white text-center text-xs text-muted">
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img.src} srcSet={img.srcSet} sizes="80px" alt="" className="h-full w-full bg-white object-contain" />
        ) : (
          <span aria-hidden className="p-1">
            {p.name}
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="font-semibold">{p.name}</span>
        {p.summary && <span className="text-sm text-muted">{p.summary}</span>}
        {children}
      </span>
    </Link>
  );
}

function KitLineHead({ kit, children }: { kit: Kit; children?: React.ReactNode }) {
  const t = getMessages();
  const img = kit.items.find((i) => i.product.images[0])?.product.images[0];
  return (
    <Link href={kitHref(kit)} className="flex items-center gap-3">
      <span className="flex aspect-[4/3] w-20 shrink-0 items-center justify-center overflow-hidden rounded bg-off-white">
        {img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img.src} srcSet={img.srcSet} sizes="80px" alt="" className="h-full w-full bg-white object-contain" />
        )}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="font-semibold">{kit.name}</span>
        <span className="text-sm text-muted">{fill(t.kits.cartNote, { items: kitContents(kit) })}</span>
        {children}
      </span>
    </Link>
  );
}
