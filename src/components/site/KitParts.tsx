import Link from "next/link";
import { CircleCheck, CircleX, Package } from "lucide-react";
import { getMessages } from "@/i18n";
import { fill, plural } from "@/i18n/fill";
import { formatRs } from "@/lib/format";
import { rentalPrice } from "@/lib/pricing";
import { chargedDays } from "@/lib/rental-days";
import { pickupAt, returnAt } from "@/lib/catalogue/dates";
import { getAvailability, getChosenDates, getPublicSettings } from "@/lib/catalogue/data";
import { kitFree, kitItemsDaily, type Kit } from "@/lib/catalogue/kits";
import { productHref } from "./GearGrid";

export const kitHref = (k: Pick<Kit, "slug">) => `/kits/${k.slug}`;

/** Small photos of what is inside (up to three). */
export function KitPhotos({ kit, size = "md" }: { kit: Kit; size?: "md" | "lg" }) {
  // Gear without a photo shows its name, so there is never a gap.
  const shown = kit.items.slice(0, 3);
  return (
    <div className={size === "lg" ? "grid grid-cols-3 gap-2" : "grid grid-cols-3 gap-1"}>
      {shown.map((i) => (
        <div key={i.product.id} className="aspect-square overflow-hidden rounded-card border border-line bg-white">
          {i.product.images[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={i.product.images[0].src} srcSet={i.product.images[0].srcSet} sizes={size === "lg" ? "33vw" : "120px"} alt="" className="size-full object-contain" loading="lazy" />
          ) : (
            <span aria-hidden className="flex size-full items-center justify-center overflow-hidden bg-off-white p-1 text-center text-xs font-medium text-muted">{i.product.name}</span>
          )}
        </div>
      ))}
    </div>
  );
}

/** "Sony A7 III, 2× Battery" */
export function kitContents(kit: Kit): string {
  return kit.items.map((i) => (i.qty > 1 ? `${i.qty}× ${i.product.name}` : i.product.name)).join(", ");
}

/** Kit cards with availability and total for the chosen dates. Reads cookies: render inside <Suspense>. */
export async function KitGrid({ kits }: { kits: Kit[] }) {
  const t = getMessages();
  const [dates, settings] = await Promise.all([getChosenDates(), getPublicSettings()]);
  const availability = dates ? await getAvailability(dates) : null;
  const days = dates ? chargedDays(pickupAt(dates), returnAt(dates), settings.graceHours) : 0;
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 md:grid-cols-3">
      {kits.map((k) => {
        const free = availability ? kitFree(k, availability) > 0 : null;
        const total = dates ? rentalPrice(k.dailyPrice, days, k.discountTiers ?? settings.discounts).total : null;
        return (
          <li key={k.id}>
            <Link
              href={kitHref(k)}
              className="flex h-full flex-col gap-3 rounded-card border border-line bg-surface p-3 outline-offset-2 hover:outline-2 hover:outline-magenta focus-visible:outline-2 focus-visible:outline-magenta"
            >
              <KitPhotos kit={k} />
              <div className="flex flex-col gap-1">
                <h2 className="font-sans text-base font-semibold [font-stretch:100%]">{k.name}</h2>
                <p className="text-sm text-muted">{kitContents(k)}</p>
              </div>
              <div className="mt-auto flex flex-col gap-1">
                {free === null ? (
                  <p className="tabular">
                    <span className="font-semibold">{formatRs(k.dailyPrice)}</span> <span className="text-sm text-muted">{t.common.perDay}</span>
                  </p>
                ) : free ? (
                  <>
                    <p className="tabular">
                      <span className="font-semibold">{formatRs(total!)}</span>{" "}
                      <span className="text-sm whitespace-nowrap text-muted">{fill(t.common.forDays, { days: plural(t.common.days, days) })}</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-sm font-medium text-success">
                      <CircleCheck aria-hidden className="size-4" />
                      {t.kits.free}
                    </p>
                  </>
                ) : (
                  <p className="flex items-center gap-1.5 text-sm font-medium text-danger">
                    <CircleX aria-hidden className="size-4" />
                    {t.kits.notFree}
                  </p>
                )}
                {kitItemsDaily(k) > k.dailyPrice && (
                  <p className="text-sm text-muted tabular">{fill(t.kits.saves, { amount: formatRs(kitItemsDaily(k) - k.dailyPrice) })}</p>
                )}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** What is inside, with links to each item's own page. */
export function KitContentsList({ kit }: { kit: Kit }) {
  const t = getMessages();
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
      {kit.items.map((i) => (
        <li key={i.product.id}>
          <Link href={productHref(i.product)} className="flex min-h-14 items-center gap-3 px-3 py-2 outline-offset-[-2px] hover:bg-hover">
            {i.product.images[0] ? (
              <div className="size-12 shrink-0 overflow-hidden rounded-card border border-line bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={i.product.images[0].src} alt="" className="size-full object-contain" loading="lazy" />
              </div>
            ) : (
              <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-card border border-line bg-off-white text-muted">
                <Package className="size-5" />
              </span>
            )}
            <span className="min-w-0 flex-1 font-medium break-words">{i.product.name}</span>
            <span className="shrink-0 text-muted tabular">{fill(t.kits.qty, { n: i.qty })}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
