import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rentalPrice, type DiscountTier, type RentalPrice } from "@/lib/pricing";
import { chargedDays } from "@/lib/rental-days";
import { getAvailability, getCatalogue, getChosenPlace, type ProductDetail } from "@/lib/catalogue/data";
import { pickupAt, returnAt, type ChosenDates } from "@/lib/catalogue/dates";
import { CART_COOKIE, isKitLine, parseCart, type CartLine } from "./cart";
import { ownHeldIds, unitsHeldOnlyBy } from "./own-hold";
import { getKits, type Kit } from "@/lib/catalogue/kits";
import { getFeatures } from "@/lib/features";
import { unitsNeeded } from "@/lib/kits";
import { chooseDiscount, cleanCode, type Coupon, type CouponCheck } from "@/lib/coupons";

export const COUPON_COOKIE = "cfy_coupon";
import { featuresFrom } from "@/lib/features-shared";
import { DEFAULT_LATE_STEPS, type LateStep } from "./counter";
import { NO_CANCELLATION_FEE, advanceAmount, type AdvanceRule, type CancellationTier, type WindowRule } from "./rules";

/** Booking rules, read fresh from Settings every time money is involved. */
export type BookingSettings = {
  depositsOn: boolean;
  advance: AdvanceRule;
  graceHours: number;
  /** Off: no late fee on any booking. */
  lateFeeOn: boolean;
  lateSteps: LateStep[];
  /** On: a share is paid by bank transfer to confirm. Off: customers choose to pay everything now or at pickup. */
  advanceOn: boolean;
  /** Off: a customer who cancels gets back everything they paid. */
  cancellationFeeOn: boolean;
  /** Share of what was paid that goes back when the shop cancels. 100 while the cancellation fee is off. */
  refundByUs: number;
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
  const { data, error } = await createAdminClient().from("settings").select("key, value").not("key", "like", "cover:%");
  if (error) throw new Error(`Could not load settings: ${error.message}`);
  const v = Object.fromEntries(data.map((r) => [r.key, r.value])) as Record<string, unknown>;
  const on = featuresFrom(v.features);
  return {
    depositsOn: on.deposits,
    advanceOn: on.advance,
    advance: on.advance ? ((v.advance as AdvanceRule) ?? { percent: 30, round_up_to: 100 }) : { percent: 100, round_up_to: 1 },
    graceHours: (v.late_grace_hours as number) ?? 2,
    lateFeeOn: on.late_fee,
    lateSteps: (v.late_return as { steps?: LateStep[] } | undefined)?.steps ?? DEFAULT_LATE_STEPS,
    discounts: (v.long_rental_discounts as DiscountTier[]) ?? [],
    checkoutHoldMinutes: (v.checkout_hold_minutes as number) ?? 20,
    reviewHold: (v.review_hold as WindowRule) ?? { hours: 24, until_hours_before_pickup: 3 },
    paymentWindow: (v.payment_window as WindowRule) ?? { hours: 12, until_hours_before_pickup: 2 },
    minNoticeVerified: (v.min_notice_hours_verified as number) ?? 3,
    minNoticeNew: (v.min_notice_hours_new as number) ?? 24,
    cancellationFeeOn: on.cancellation_fee,
    refundByUs: on.cancellation_fee ? ((v.cancellation_by_us as { refund_percent?: number } | undefined)?.refund_percent ?? 100) : 100,
    cancellation: on.cancellation_fee ? ((v.cancellation_by_customer as CancellationTier[]) ?? []) : NO_CANCELLATION_FEE,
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

export type KitQuoteLine = {
  kit: Kit;
  qty: number;
  price: RentalPrice; // for one kit
  lineTotal: number;
  deposit: number; // for all kits on this line
  /** First item that is short for these dates, if any. */
  shortOf: string | null;
  ok: boolean;
};

export type QuoteCoupon = { id: string; code: string; amount: number } & Pick<Coupon, "kind" | "value" | "minSpend" | "canCombine">;

export type Quote = {
  lines: QuoteLine[];
  kits: KitQuoteLine[];
  /** Coupon taken off the rental fee (rentalFee is already after it). Never the deposit. */
  coupon: QuoteCoupon | null;
  /** A code was entered but can't be used: why. */
  couponProblem: { code: string; reason: Extract<CouponCheck, { ok: false }>["reason"] | "unknown" } | null;
  /** Coupon or long-rental discount, whichever saves more: which one the customer got, when it matters. */
  couponNote: { code: string; kept: "coupon" | "longRental" } | null;
  days: number;
  rentalFee: number;
  fullPrice: number;
  discount: number;
  depositTotal: number;
  advance: number;
  balance: number;
  allFree: boolean;
};

/** The coupon code the customer typed (cookie), tidied. */
export const getCouponCode = cache(async (): Promise<string | null> => {
  await connection();
  const raw = (await cookies()).get(COUPON_COOKIE)?.value;
  return raw ? cleanCode(raw) || null : null;
});

/** A coupon by code, with how many live bookings use it now (server key: coupons are private). */
export async function findCoupon(code: string): Promise<{ coupon: Coupon; usedBy: number } | null> {
  const db = createAdminClient();
  const { data } = await db.from("coupons").select("id, code, kind, value, valid_from, valid_to, max_uses, min_spend, active, can_combine").eq("code", code).maybeSingle();
  if (!data) return null;
  const { count } = await db.from("bookings").select("id", { count: "exact", head: true }).eq("coupon_id", data.id).not("status", "in", "(expired,rejected,cancelled)");
  return {
    coupon: { id: data.id, code: data.code, kind: data.kind as Coupon["kind"], value: data.value, validFrom: data.valid_from, validTo: data.valid_to, maxUses: data.max_uses, minSpend: data.min_spend, active: data.active, canCombine: data.can_combine },
    usedBy: count ?? 0,
  };
}

/** Cart lines from the cookie (unchecked). */
export const getCartLines = cache(async (): Promise<CartLine[]> => {
  await connection();
  const jar = await cookies();
  return parseCart(jar.get(CART_COOKIE)?.value);
});

/**
 * Prices a cart for the chosen dates. Prices and deposits come straight from the database (not the
 * cache), so a price changed a moment ago is used. Unknown, hidden or archived products drop out.
 * `staffPlace`: staff book for someone at this branch, so nothing is read from the browser's own
 * cookies (chosen place, coupon, unfinished booking).
 */
export async function quoteCart(cart: CartLine[], dates: ChosenDates, settings?: BookingSettings, staffPlace?: string): Promise<Quote> {
  const s = settings ?? (await getBookingSettings());
  const gear = cart.filter((l) => !isKitLine(l));
  const features = await getFeatures();
  const kitCart = features.kits ? cart.filter(isKitLine).map((l) => ({ id: l.id.slice(1), qty: l.qty })) : [];
  const ids = gear.map((l) => l.id);
  const kitIds = kitCart.map((l) => l.id);
  const db = createAdminClient();
  const [catalogue, seen, fresh, kits, freshKits, held, place] = await Promise.all([
    getCatalogue(),
    staffPlace ? getAvailability(dates, staffPlace) : getAvailability(dates),
    ids.length ? db.from("products").select("id, daily_price, deposit, discount_tiers, published, archived_at").in("id", ids) : Promise.resolve({ data: [], error: null }),
    kitIds.length ? getKits() : Promise.resolve([] as Kit[]),
    kitIds.length ? db.from("kits").select("id, daily_price, deposit, discount_tiers, published, archived_at").in("id", kitIds) : Promise.resolve({ data: [], error: null }),
    staffPlace ? [] : ownHeldIds(),
    staffPlace ? { slug: staffPlace } : getChosenPlace(),
  ]);
  // The customer's own unfinished booking must not make their gear look taken.
  const mine = await unitsHeldOnlyBy(held, dates, place.slug, s.prepGapHours);
  const availability = new Map([...seen].map(([id, a]) => [id, mine.has(id) ? { ...a, freeUnits: a.freeUnits + mine.get(id)! } : a]));
  if (fresh.error) throw new Error(fresh.error.message);
  if (freshKits.error) throw new Error(freshKits.error.message);
  const live = new Map((fresh.data ?? []).filter((p) => p.published && !p.archived_at).map((p) => [p.id, p]));
  const liveKits = new Map((freshKits.data ?? []).filter((k) => k.published && !k.archived_at).map((k) => [k.id, k]));
  const byId = new Map(catalogue.products.map((p) => [p.id, p]));
  const kitById = new Map(kits.map((k) => [k.id, k]));
  const days = chargedDays(pickupAt(dates), returnAt(dates), s.graceHours);
  // Deposits switched off (Settings → Features on or off): every deposit is Rs 0, and that is what the
  // booking saves. Switched on again, each item's own deposit is used.
  const dep = (amount: number) => (features.deposits ? amount : 0);

  const keptGear = gear.filter((l) => byId.has(l.id) && live.has(l.id));
  const keptKits = kitCart.filter((l) => kitById.has(l.id) && liveKits.has(l.id));
  // Gear on its own and gear inside kits share the same units: count them together.
  const need = unitsNeeded(
    keptGear,
    keptKits.map((l) => ({ qty: l.qty, items: kitById.get(l.id)!.items.map((i) => ({ productId: i.product.id, qty: i.qty })) })),
  );
  const freeOf = (id: string) => availability.get(id)?.freeUnits ?? 0;
  const enough = (id: string) => freeOf(id) >= (need.get(id) ?? 0);

  const lines: QuoteLine[] = [];
  for (const l of keptGear) {
    const shown = byId.get(l.id)!;
    const row = live.get(l.id)!;
    const price = rentalPrice(row.daily_price, days, (row.discount_tiers as DiscountTier[] | null) ?? s.discounts);
    const a = availability.get(l.id);
    lines.push({
      product: { ...shown, dailyPrice: row.daily_price, deposit: dep(row.deposit), discountTiers: (row.discount_tiers as DiscountTier[] | null) ?? null },
      qty: l.qty,
      price,
      lineTotal: price.total * l.qty,
      deposit: dep(row.deposit) * l.qty,
      freeUnits: a?.freeUnits ?? 0,
      nextFree: a?.nextFree ?? null,
      ok: enough(l.id),
    });
  }
  const kitLines: KitQuoteLine[] = keptKits.map((l) => {
    const row = liveKits.get(l.id)!;
    const kit = { ...kitById.get(l.id)!, dailyPrice: row.daily_price, deposit: dep(row.deposit), discountTiers: (row.discount_tiers as DiscountTier[] | null) ?? null };
    const price = rentalPrice(row.daily_price, days, (row.discount_tiers as DiscountTier[] | null) ?? s.discounts);
    const short = kit.items.find((i) => !enough(i.product.id));
    return { kit, qty: l.qty, price, lineTotal: price.total * l.qty, deposit: dep(row.deposit) * l.qty, shortOf: short?.product.name ?? null, ok: !short };
  });

  // Gear that isn't free is shown but never counted in the money. Checkout stays closed until it is gone (allFree).
  const counted = [...lines, ...kitLines].filter((l) => l.ok);
  const fullPrice = counted.reduce((n, l) => n + l.price.fullPrice * l.qty, 0);
  let beforeCoupon = counted.reduce((n, l) => n + l.lineTotal, 0);
  let coupon: QuoteCoupon | null = null;
  let couponProblem: Quote["couponProblem"] = null;
  let couponNote: Quote["couponNote"] = null;
  const code = features.coupons && !staffPlace ? await getCouponCode() : null;
  if (code && beforeCoupon > 0) {
    const found = await findCoupon(code);
    const choice = found ? chooseDiscount(found.coupon, fullPrice, beforeCoupon, found.usedBy, new Date()) : null;
    if (!found || !choice) couponProblem = { code, reason: "unknown" };
    else if (choice.use === "none") couponProblem = { code, reason: choice.reason };
    else if (choice.use === "longRental") couponNote = { code: found.coupon.code, kept: "longRental" };
    else {
      const { id, code: used, kind, value, minSpend, canCombine } = found.coupon;
      coupon = { id, code: used, amount: choice.amount, kind, value, minSpend, canCombine };
      if (choice.dropLongRental) {
        // The coupon saves more: every line goes back to its full price, then the coupon comes off.
        couponNote = { code: found.coupon.code, kept: "coupon" };
        for (const l of lines) {
          l.price = rentalPrice(l.product.dailyPrice, days, []);
          l.lineTotal = l.price.total * l.qty;
        }
        for (const l of kitLines) {
          l.price = rentalPrice(l.kit.dailyPrice, days, []);
          l.lineTotal = l.price.total * l.qty;
        }
        beforeCoupon = fullPrice;
      }
    }
  }
  const rentalFee = beforeCoupon - (coupon?.amount ?? 0);
  const depositTotal = counted.reduce((n, l) => n + l.deposit, 0);
  const advance = advanceAmount(rentalFee, s.advance);
  const count = lines.length + kitLines.length;
  return {
    lines,
    kits: kitLines,
    coupon,
    couponProblem,
    couponNote,
    days,
    rentalFee,
    fullPrice,
    discount: fullPrice - beforeCoupon,
    depositTotal,
    advance,
    balance: rentalFee - advance,
    allFree: count > 0 && lines.every((l) => l.ok) && kitLines.every((l) => l.ok),
  };
}
