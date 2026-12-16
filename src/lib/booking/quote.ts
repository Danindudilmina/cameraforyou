import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rentalPrice, type DiscountTier, type RentalPrice } from "@/lib/pricing";
import { chargedDays } from "@/lib/rental-days";
import { getAvailability, getCatalogue, type ProductDetail } from "@/lib/catalogue/data";
import { pickupAt, returnAt, type ChosenDates } from "@/lib/catalogue/dates";
import { CART_COOKIE, parseCart, type CartLine } from "./cart";
import { advanceAmount, type AdvanceRule, type CancellationTier, type WindowRule } from "./rules";

/** Booking rules, read fresh from Settings every time money is involved. */
export type BookingSettings = {
  advance: AdvanceRule;
  graceHours: number;
  discounts: DiscountTier[];
  checkoutHoldMinutes: number;
  reviewHold: WindowRule;
  paymentWindow: WindowRule;
  minNoticeVerified: number;
  minNoticeNew: number;
  cancellation: CancellationTier[];
  bank: { bank: string; branch: string; account_name: string; account_number: string };
  payhereEnabled: boolean;
  idRetentionDays: number;
  prepGapHours: number;
  maxDaysAhead: number;
};

export async function getBookingSettings(): Promise<BookingSettings> {
  const { data, error } = await createAdminClient().from("settings").select("key, value");
  if (error) throw new Error(`Could not load settings: ${error.message}`);
  const v = Object.fromEntries(data.map((r) => [r.key, r.value])) as Record<string, unknown>;
  return {
    advance: (v.advance as AdvanceRule) ?? { percent: 30, round_up_to: 100 },
    graceHours: (v.late_grace_hours as number) ?? 2,
    discounts: (v.long_rental_discounts as DiscountTier[]) ?? [],
    checkoutHoldMinutes: (v.checkout_hold_minutes as number) ?? 20,
    reviewHold: (v.review_hold as WindowRule) ?? { hours: 24, until_hours_before_pickup: 3 },
    paymentWindow: (v.payment_window as WindowRule) ?? { hours: 12, until_hours_before_pickup: 2 },
    minNoticeVerified: (v.min_notice_hours_verified as number) ?? 3,
    minNoticeNew: (v.min_notice_hours_new as number) ?? 24,
    cancellation: (v.cancellation_by_customer as CancellationTier[]) ?? [],
    bank: (v.bank_details as BookingSettings["bank"]) ?? { bank: "", branch: "", account_name: "", account_number: "" },
    payhereEnabled: v.payhere_enabled === true,
    idRetentionDays: (v.id_image_retention_days as number) ?? 90,
    prepGapHours: (v.prep_gap_hours as number) ?? 2,
    maxDaysAhead: (v.max_days_ahead as number) ?? 90,
  };
}

export type QuoteLine = {
  product: ProductDetail;
  qty: number;
  price: RentalPrice; // for one unit
  lineTotal: number;
  deposit: number; // for all units on this line
  freeUnits: number;
  nextFree: string | null;
  ok: boolean;
};

export type Quote = {
  lines: QuoteLine[];
  days: number;
  rentalFee: number;
  fullPrice: number;
  discount: number;
  depositTotal: number;
  advance: number;
  balance: number;
  allFree: boolean;
};

/** Cart lines from the cookie (unchecked). */
export const getCartLines = cache(async (): Promise<CartLine[]> => {
  await connection();
  const jar = await cookies();
  return parseCart(jar.get(CART_COOKIE)?.value);
});

/**
 * Prices a cart for the chosen dates. Prices and deposits come straight from the database (not the
 * cache), so a price changed a moment ago is used. Unknown, hidden or archived products drop out.
 */
export async function quoteCart(cart: CartLine[], dates: ChosenDates, settings?: BookingSettings): Promise<Quote> {
  const s = settings ?? (await getBookingSettings());
  const ids = cart.map((l) => l.id);
  const [catalogue, availability, fresh] = await Promise.all([
    getCatalogue(),
    getAvailability(dates),
    ids.length
      ? createAdminClient().from("products").select("id, daily_price, deposit, discount_tiers, published, archived_at").in("id", ids)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (fresh.error) throw new Error(fresh.error.message);
  const live = new Map((fresh.data ?? []).filter((p) => p.published && !p.archived_at).map((p) => [p.id, p]));
  const byId = new Map(catalogue.products.map((p) => [p.id, p]));
  const days = chargedDays(pickupAt(dates), returnAt(dates), s.graceHours);

  const lines: QuoteLine[] = [];
  for (const l of cart) {
    const shown = byId.get(l.id);
    const db = live.get(l.id);
    if (!shown || !db) continue;
    const price = rentalPrice(db.daily_price, days, (db.discount_tiers as DiscountTier[] | null) ?? s.discounts);
    const a = availability.get(l.id);
    const free = a?.freeUnits ?? 0;
    lines.push({
      product: { ...shown, dailyPrice: db.daily_price, deposit: db.deposit },
      qty: l.qty,
      price,
      lineTotal: price.total * l.qty,
      deposit: db.deposit * l.qty,
      freeUnits: free,
            nextFree: a?.nextFree ?? null,
      ok: free >= l.qty,
    });
  }
  const rentalFee = lines.reduce((n, l) => n + l.lineTotal, 0);
  const fullPrice = lines.reduce((n, l) => n + l.price.fullPrice * l.qty, 0);
  const depositTotal = lines.reduce((n, l) => n + l.deposit, 0);
  const advance = advanceAmount(rentalFee, s.advance);
  return {
    lines,
    days,
    rentalFee,
    fullPrice,
    discount: fullPrice - rentalFee,
    depositTotal,
    advance,
    balance: rentalFee - advance,
    allFree: lines.length > 0 && lines.every((l) => l.ok),
  };
}
