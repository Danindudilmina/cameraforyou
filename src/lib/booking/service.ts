import "server-only";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStaffSession } from "@/lib/auth";
import { getChosenDates, getChosenPlace, getPublicSettings, rulesFor } from "@/lib/catalogue/data";
import { isOpenAt, nextOpenAt, pickupAt, returnAt, type ChosenDates } from "@/lib/catalogue/dates";
import { depositText, formatDayTime, formatRs } from "@/lib/format";
import type { Customer } from "@/lib/customer";
import { mineKey, readNumber } from "./mine";
import { bankPayments, givenBack, notReceived } from "./counter";
import { sendEmail, ownerEmail } from "@/lib/messages/send";
import { customerEmails, ownerEmails, refundText, type BookingFacts } from "@/lib/messages/templates";
import { NO_CANCELLATION_FEE, type CancellationTier, displayPhone, customerRefundPercent, hoursBefore, refundAmount, replyDeadline, windowDeadline } from "./rules";
import { ownHeldIds } from "./own-hold";
import { getBookingSettings, getCartLines, quoteCart, type BookingSettings, type Quote } from "./quote";
import { splitKitTotal } from "@/lib/kits";
import { bookingToken, bookingUrl, hashToken, shareToken, siteUrl, tokenMatches } from "./token";
import { freeAlertsSoon } from "@/lib/alerts";
import { alreadyThere, stableId } from "@/lib/stable-id";
import { getMessages } from "@/i18n";
import { termsValues } from "@/lib/terms";

export type BookingStatus =
  | "held" | "awaiting_review" | "awaiting_payment" | "payment_review" | "confirmed"
  | "picked_up" | "returned" | "closed" | "expired" | "rejected" | "cancelled" | "no_show";

export type BookingView = {
  id: string;
  code: string;
  status: BookingStatus;
  statusReason: string | null;
  pickupAt: string;
  returnAt: string;
  chargedDays: number;
  rentalFee: number;
  /** Long-rental discount plus any a staff member added (`staffDiscount` tells them apart). */
  discount: number;
  discountReason: string | null;
  /** Coupon taken off the rental fee (rentalFee is after it). */
  coupon: { code: string; amount: number } | null;
  advance: number;
  depositTotal: number;
  holdExpiresAt: string | null;
  paymentDueAt: string | null;
  createdAt: string;
  accessTokenHash: string;
  isDemo: boolean;
  location: { name: string; slug: string; mapUrl: string | null };
  customer: { id: string; fullName: string; phone: string; email: string | null; whatsappOptIn: boolean; verification: Customer["verification"]; flag: Customer["flag"]; authUserId: string | null; isDemo?: boolean };
  items: { id: string; productId: string; name: string; dailyPrice: number; deposit: number; lineTotal: number; unitId: string | null; serial: string | null; unitLabel: string | null; shortCode: string | null; inBox: string[]; kitId?: string | null; itemStatus: string; returnedAt: string | null; inspectedAt: string | null; addedAtPickup: boolean }[];
  privateNotes: string | null;
  priceSnapshot: { discounts?: { min_days: number; percent: number }[]; grace_hours?: number } & Record<string, unknown>;
  events: { toStatus: BookingStatus; createdAt: string; reason: string | null }[];
  payments: { id: string; kind: string; method: string; amount: number; status: string; slipPath: string | null; createdAt: string; note: string | null; corrects: string | null }[];
};

const SELECT = `id, code, status, status_reason, pickup_at, return_at, charged_days, rental_fee, discount_amount, discount_reason, coupon_discount, advance_amount,
  deposit_total, hold_expires_at, payment_due_at, created_at, access_token_hash, is_demo, private_notes, price_snapshot,
  locations (name, slug, map_url),
  customers (id, full_name, phone, email, whatsapp_opt_in, verification, flag, auth_user_id, is_demo),
  booking_items (id, product_id, kit_id, daily_price, deposit, line_total, unit_id, item_status, returned_at, inspected_at, created_at, added_at_pickup_by, products (name, in_box), units (serial_number, label, short_code)),
  booking_events (to_status, created_at, reason),
  payments (id, kind, method, amount, status, slip_path, created_at, note, corrects_payment_id)`;

function one<T>(v: T | T[] | null | undefined): T | null {
  return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
}

/** Loads a booking with everything needed to show it. Server only: callers check who may see it. */
export async function loadBooking(code: string): Promise<BookingView | null> {
  if (!/^CFY-[A-Z2-9]{4,6}$/.test(code)) return null;
  const { data: b, error } = await createAdminClient().from("bookings").select(SELECT).eq("code", code).maybeSingle();
  // The database did not answer: never tell a customer who paid that their booking does not exist.
  if (error) throw new Error(`Booking could not be loaded: ${error.message}`);
  if (!b) return null;
  // Slips count as paid without a check (owner, 23 Dec 2026). This settles any slip still waiting on a booked booking.
  const waiting = (b.payments ?? []).filter((p) => p.kind === "advance" && p.status === "pending" && p.slip_path);
  if (waiting.length && ["confirmed", "picked_up"].includes(b.status)) {
    for (const p of waiting) if (await countSlipAsPaid(p.id)) p.status = "confirmed";
  }
  const loc = one(b.locations)!;
  const c = one(b.customers)!;
  return {
    id: b.id,
    code: b.code,
    status: b.status,
    statusReason: b.status_reason,
    pickupAt: b.pickup_at,
    returnAt: b.return_at,
    chargedDays: b.charged_days,
    rentalFee: b.rental_fee,
    discount: b.discount_amount,
    discountReason: b.discount_reason,
    coupon:
      b.coupon_discount > 0
        ? { code: String(((b.price_snapshot ?? {}) as { coupon?: { code?: string } }).coupon?.code ?? ""), amount: b.coupon_discount }
        : null,
    advance: b.advance_amount,
    depositTotal: b.deposit_total,
    holdExpiresAt: b.hold_expires_at,
    paymentDueAt: b.payment_due_at,
    createdAt: b.created_at,
    accessTokenHash: b.access_token_hash,
    isDemo: b.is_demo,
    location: { name: loc.name, slug: loc.slug, mapUrl: loc.map_url ?? null },
    customer: { id: c.id, fullName: c.full_name, phone: c.phone, email: c.email, whatsappOptIn: Boolean(c.whatsapp_opt_in), verification: c.verification, flag: c.flag, authUserId: c.auth_user_id, isDemo: Boolean(c.is_demo) },
    items: [...(b.booking_items ?? [])]
      .sort((x, y) => x.created_at.localeCompare(y.created_at) || x.id.localeCompare(y.id))
      .map((i) => ({
        id: i.id,
        productId: i.product_id,
        kitId: i.kit_id,
        name: one(i.products)?.name ?? "",
        dailyPrice: i.daily_price,
        deposit: i.deposit,
        lineTotal: i.line_total,
        unitId: i.unit_id,
        serial: one(i.units)?.serial_number ?? null,
        unitLabel: one(i.units)?.label ?? null,
        shortCode: one(i.units)?.short_code ?? null,
        inBox: one(i.products)?.in_box ?? [],
        itemStatus: i.item_status,
        returnedAt: i.returned_at,
        inspectedAt: i.inspected_at,
        addedAtPickup: Boolean(i.added_at_pickup_by),
      })),
    privateNotes: b.private_notes,
    priceSnapshot: (b.price_snapshot ?? {}) as BookingView["priceSnapshot"],
    events: [...(b.booking_events ?? [])]
      .sort((x, y) => x.created_at.localeCompare(y.created_at))
      .map((e) => ({ toStatus: e.to_status, createdAt: e.created_at, reason: e.reason })),
    payments: [...(b.payments ?? [])]
      .sort((x, y) => x.created_at.localeCompare(y.created_at))
      .map((p) => ({ id: p.id, kind: p.kind, method: p.method, amount: p.amount, status: p.status, slipPath: p.slip_path, createdAt: p.created_at, note: p.note, corrects: p.corrects_payment_id })),
  };
}

/**
 * Who may open a booking: the private link, the phone it was booked on (saved key), any device where
 * the customer's WhatsApp number was entered, or staff. The number alone is the owner's decision
 * (24 Dec 2026), made knowing that anyone can type one. It opens and changes everything except the
 * signed agreement (signature, ID number), and is given a share link (shareUrl) instead of the private one, which opens that.
 */
export async function canViewBooking(b: BookingView, token: string | null | undefined): Promise<"link" | "customer" | "number" | "staff" | null> {
  if (tokenMatches(token, b.accessTokenHash)) return "link";
  if (tokenMatches(await mineKey(b.code), b.accessTokenHash)) return "customer";
  if ((await readNumber()) === b.customer.phone || tokenMatches(token, hashToken(shareToken(b.id)))) return "number";
  const staff = await getStaffSession();
  if (staff.ok && staff.session.role !== "partner") return "staff";
  return null;
}

/** For wording: "" when the whole rental is paid now, a value when it is only an advance. */
export function partText(b: Pick<BookingView, "advance" | "rentalFee">): string {
  return b.advance > 0 && b.advance < b.rentalFee ? "yes" : "";
}

/** Advance money confirmed so far (refunds are separate entries). */
export function paidAdvance(b: BookingView): number {
  return Math.max(0, b.payments.filter((p) => p.kind === "advance" && p.status === "confirmed").reduce((n, p) => n + p.amount, 0) - notReceived(b.payments) - givenBack(b.payments));
}

async function countSlipAsPaid(paymentId: string): Promise<boolean> {
  const { error } = await createAdminClient().from("payments").update({ status: "confirmed" }).eq("id", paymentId).eq("status", "pending");
  return !error;
}

/** A slip payment counted as paid, unless staff already said the money never came. */
export function paidSlip(b: Pick<BookingView, "payments">) {
  return bankPayments(b.payments).find((p) => p.kind === "advance") ?? null;
}

/** A slip that could not book the gear (payment_review): the only slip staff must decide. */
export function pendingSlip(b: BookingView) {
  return b.payments.find((p) => p.kind === "advance" && p.status === "pending") ?? null;
}

/** Item names, grouping identical ones: "Sony A7 III × 2". */
export function itemLines(b: Pick<BookingView, "items">): string[] {
  const counts = new Map<string, number>();
  for (const i of b.items) counts.set(i.name, (counts.get(i.name) ?? 0) + 1);
  return [...counts].map(([name, n]) => (n > 1 ? `${name} × ${n}` : name));
}

type SnapshotKit = { name: string; qty: number; total: number; items: { product_id: string; name: string; qty: number }[] };

/**
 * The booking's kits (name, price for the rental, what is inside) and the other gear, for showing
 * a kit as one line with its items underneath. Kits come from the price saved on the booking.
 */
export function kitGroups(b: Pick<BookingView, "items" | "priceSnapshot">): { kits: { name: string; qty: number; total: number; items: string[] }[]; rest: string[] } {
  const kits = (Array.isArray(b.priceSnapshot.kits) ? b.priceSnapshot.kits : []) as SnapshotKit[];
  const left = new Map<string, number>();
  for (const i of b.items) left.set(i.productId, (left.get(i.productId) ?? 0) + 1);
  for (const k of kits) for (const i of k.items) left.set(i.product_id, (left.get(i.product_id) ?? 0) - i.qty * k.qty);
  const rest = new Map<string, number>();
  const seen = new Map<string, number>();
  for (const i of b.items) {
    const used = seen.get(i.productId) ?? 0;
    seen.set(i.productId, used + 1);
    if (used < (left.get(i.productId) ?? 0)) rest.set(i.name, (rest.get(i.name) ?? 0) + 1);
  }
  return {
    kits: kits.map((k) => ({ name: k.name, qty: k.qty, total: k.total * k.qty, items: k.items.map((i) => (i.qty > 1 ? `${i.name} × ${i.qty}` : i.name)) })),
    rest: [...rest].map(([name, n]) => (n > 1 ? `${name} × ${n}` : name)),
  };
}

export function facts(b: BookingView): BookingFacts {
  return {
    code: b.code,
    name: b.customer.fullName.split(" ")[0] || b.customer.fullName,
    items: itemLines(b).join("\n"),
    pickup: formatDayTime(new Date(b.pickupAt)),
    return: formatDayTime(new Date(b.returnAt)),
    place: b.location.name,
    link: bookingUrl(b.code, b.id),
  };
}

const adminLink = (code: string) => `${siteUrl()}/admin/bookings/${code}`;

// ---------------------------------------------------------------------------
// Starting a booking (cart -> held)
// ---------------------------------------------------------------------------

export type StartResult =
  | { ok: true; code: string; id: string }
  | { ok: false; reason: "noDates" | "empty" | "unavailable" | "tooSoon" | "blocked" | "couponGone" | "generic" | /** A booking with this id is already saved. */ "same"; name?: string };

/**
 * Owner decision (19 Dec 2026): customers no longer upload ID online; staff check the original NIC
 * or passport at pickup. Only customers the owner marked "approve each time" still wait for a yes.
 */
export function needsReview(c: Pick<Customer, "flag">): boolean {
  return c.flag === "needs_approval";
}

/** Not yet seen in person: the longer minimum notice applies (Settings). */
export function isNewCustomer(c: Pick<Customer, "verification">): boolean {
  return c.verification !== "verified";
}

export async function startBooking(customer: Customer, extra: { purpose: string | null; note: string | null }): Promise<StartResult> {
  if (customer.flag === "do_not_rent") return { ok: false, reason: "blocked" };
  const [dates, cart, settings] = await Promise.all([getChosenDates(), getCartLines(), getBookingSettings()]);
  if (!dates) return { ok: false, reason: "noDates" };
  if (!cart.length) return { ok: false, reason: "empty" };

  const pickup = pickupAt(dates);
  const now = new Date();
  const notice = isNewCustomer(customer) || needsReview(customer) ? settings.minNoticeNew : settings.minNoticeVerified;
  if (hoursBefore(now, pickup) < notice) return { ok: false, reason: "tooSoon" };

  const quote = await quoteCart(cart, dates, settings);
  const problem = quoteProblem(quote);
  if (problem) return problem;

  const db = createAdminClient();
  // One unfinished checkout per customer: release any older one first.
  const { data: before, error } = await db.from("bookings").select("id, status").eq("customer_id", customer.id);
  if (error) throw new Error(error.message);
  const oldHeld = before.filter((o) => o.status === "held");
  // Also one started on this phone with another number.
  for (const id of new Set([...oldHeld.map((o) => o.id as string), ...(await ownHeldIds())])) await db.rpc("move_booking", { p_booking: id, p_to: "expired", p_reason: "Started a new booking" });

  // Booked at the place the customer chose.
  const placeSlug = (await getChosenPlace()).slug;
  // Two taps at the same moment work out the same id: the database keeps the first, and both get it.
  const gear = cart.map((l) => `${l.id}:${l.qty}`).sort().join(",");
  const id = stableId("checkout", customer.id, placeSlug, pickup.toISOString(), returnAt(dates).toISOString(), gear, before.length);
  const held = await holdGear(customer, { dates, placeSlug, quote, settings, ...extra, id });
  if (held.ok || held.reason !== "same") return held;
  const { data: first } = await db.from("bookings").select("id, code").eq("id", id).maybeSingle();
  return first ? { ok: true, id: first.id, code: first.code } : { ok: false, reason: "generic" };
}

/** Why this gear can't be booked, or null when all of it is free. */
export function quoteProblem(quote: Quote): Extract<StartResult, { ok: false }> | null {
  if (!quote.lines.length && !quote.kits.length) return { ok: false, reason: "empty" };
  const notFree = quote.lines.find((l) => !l.ok);
  if (notFree) return { ok: false, reason: "unavailable", name: notFree.product.name };
  const kitShort = quote.kits.find((l) => !l.ok);
  if (kitShort) return { ok: false, reason: "unavailable", name: kitShort.kit.name };
  return null;
}

/**
 * Saves the booking as "held" and reserves the units, only from that place's stock. The database refuses
 * a unit that is already taken. Used by the customer site and by staff booking for someone (staff-booking.ts).
 */
export async function holdGear(
  customer: Pick<Customer, "id">,
  { dates, placeSlug, quote, settings, purpose, note, id = randomUUID() }: { dates: ChosenDates; placeSlug: string; quote: Quote; settings: BookingSettings; purpose: string | null; note: string | null; /** Given by the caller when the same booking may be sent twice. */ id?: string },
): Promise<StartResult> {
  const db = createAdminClient();
  const now = new Date();
  const { data: loc } = await db.from("locations").select("id").eq("slug", placeSlug).eq("active", true).single();
  const { data: terms } = await db
    .from("policy_versions")
    .select("id")
    .eq("kind", "rental_terms")
    .not("published_at", "is", null)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  const items = quote.lines.flatMap((l) =>
    Array.from({ length: l.qty }, () => ({ product_id: l.product.id, daily_price: l.product.dailyPrice, deposit: l.product.deposit, line_total: l.price.total })),
  );
  // A kit becomes one booking item per unit inside it; its price and deposit are shared out so the
  // items add up exactly to the kit's own price.
  const kitItems = quote.kits.flatMap((l) =>
    Array.from({ length: l.qty }, () => {
      const units = l.kit.items.flatMap((i) => Array.from({ length: i.qty }, () => i.product));
      const totals = splitKitTotal(l.price.total, units);
      const deposits = splitKitTotal(l.kit.deposit, units);
      return units.map((p, n) => ({ product_id: p.id, daily_price: p.dailyPrice, deposit: deposits[n], line_total: totals[n], kit_id: l.kit.id }));
    }).flat(),
  );
  items.push(...kitItems.map((k) => ({ product_id: k.product_id, daily_price: k.daily_price, deposit: k.deposit, line_total: k.line_total })));
  const snapshot = {
    days: quote.days,
    lines: quote.lines.map((l) => ({
      product_id: l.product.id,
      name: l.product.name,
      qty: l.qty,
      daily_price: l.product.dailyPrice,
      deposit: l.product.deposit,
      full_price: l.price.fullPrice,
      total: l.price.total,
      discount_percent: l.price.discountPercent,
      capped_at_days: l.price.cappedAtDays ?? null,
      // Its own long-rental discounts; null = the shop's. Used when the dates change.
      tiers: l.product.discountTiers,
    })),
    kits: quote.kits.map((l) => ({
      kit_id: l.kit.id,
      name: l.kit.name,
      qty: l.qty,
      daily_price: l.kit.dailyPrice,
      deposit: l.kit.deposit,
      full_price: l.price.fullPrice,
      total: l.price.total,
      discount_percent: l.price.discountPercent,
      tiers: l.kit.discountTiers,
      items: l.kit.items.map((i) => ({ product_id: i.product.id, name: i.product.name, qty: i.qty })),
    })),
    coupon: quote.coupon ? { code: quote.coupon.code, amount: quote.coupon.amount, kind: quote.coupon.kind, value: quote.coupon.value, min_spend: quote.coupon.minSpend, can_combine: quote.coupon.canCombine } : null,
    advance_rule: settings.advance,
    discounts: settings.discounts,
    grace_hours: settings.graceHours,
    late_steps: settings.lateFeeOn ? settings.lateSteps : [],
    cancellation: settings.cancellation,
    refund_by_us: settings.refundByUs,
    // The rental terms as they read today: a switch changed later never changes what was agreed.
    terms: termsValues(settings, getMessages().policies),
  };
  const holdUntil = new Date(now.getTime() + settings.checkoutHoldMinutes * 60_000);
  const isDemo = quote.lines.some((l) => l.product.isDemo) || quote.kits.some((l) => l.kit.isDemo || l.kit.items.some((i) => i.product.isDemo));

  const { data: code, error } = await db.rpc("create_held_booking", {
    p_booking_id: id,
    p_token_hash: hashToken(bookingToken(id)),
    p_customer: customer.id,
    p_location: loc!.id,
    p_pickup: pickupAt(dates).toISOString(),
    p_return: returnAt(dates).toISOString(),
    p_items: items,
    p_money: {
      charged_days: quote.days,
      rental_fee: quote.rentalFee,
      discount_amount: quote.discount,
      discount_reason: quote.discount ? "Long-rental discount" : null,
      advance_amount: quote.advance,
      deposit_total: quote.depositTotal,
      terms_version_id: terms?.id ?? "",
      snapshot,
    },
    p_hold_until: holdUntil.toISOString(),
    p_purpose: purpose,
    p_note: note,
    p_is_demo: isDemo,
  });
  if (alreadyThere(error)) return { ok: false, reason: "same" };
  if (!error && quote.coupon) {
    // One coupon per booking; the database checks the usage limit one booking at a time.
    const claim = await db.rpc("claim_coupon", { p_booking: id, p_coupon: quote.coupon.id, p_discount: quote.coupon.amount });
    if (claim.error) {
      await db.rpc("move_booking", { p_booking: id, p_to: "expired", p_reason: "Coupon could no longer be used" });
      return { ok: false, reason: "couponGone", name: quote.coupon.code };
    }
  }
  if (!error && kitItems.length) {
    // Mark which booking items belong to which kit. Items of the same product with the same price
    // and deposit are interchangeable, so match on all three.
    const { data: rows } = await db.from("booking_items").select("id, product_id, line_total, deposit").eq("booking_id", id).is("kit_id", null);
    const key = (r: { product_id: string; line_total: number; deposit: number }) => `${r.product_id}|${r.line_total}|${r.deposit}`;
    const pool = new Map<string, string[]>();
    for (const r of rows ?? []) pool.set(key(r), [...(pool.get(key(r)) ?? []), r.id]);
    const byKit = new Map<string, string[]>();
    for (const k of kitItems) {
      const itemId = pool.get(key(k))?.pop();
      if (itemId) byKit.set(k.kit_id, [...(byKit.get(k.kit_id) ?? []), itemId]);
    }
    for (const [kitId, itemIds] of byKit) await db.from("booking_items").update({ kit_id: kitId }).in("id", itemIds);
  }
  if (error) {
    if (error.message === "unavailable") {
      const name = quote.lines.find((l) => l.product.id === error.details)?.product.name ?? quote.kits.find((l) => l.kit.items.some((i) => i.product.id === error.details))?.kit.name;
      return { ok: false, reason: "unavailable", name };
    }
    console.error("create_held_booking failed:", error.message);
    return { ok: false, reason: "generic" };
  }
  return { ok: true, code: code as string, id };
}

// ---------------------------------------------------------------------------
// Sending the booking: held -> confirmed (pay at pickup), awaiting_payment (pay now by bank),
// or awaiting_review (customers the owner approves each time).
// ---------------------------------------------------------------------------

export type PayChoice = "now" | "pickup";
/** Staff member booking for a customer. The owner's own booking needs no further yes from the owner. */
export type BookedBy = { userId: string; name: string; isOwner: boolean };

export async function submitBooking(b: BookingView, settings: BookingSettings, pay: PayChoice = "now", by?: BookedBy): Promise<{ ok: true } | { ok: false; reason: "expired" | "unavailable" | "generic" }> {
  const now = new Date();
  if (b.status !== "held") return { ok: false, reason: "expired" };
  if (b.holdExpiresAt && new Date(b.holdExpiresAt) <= now) return { ok: false, reason: "expired" };
  const review = needsReview(b.customer) && !by?.isOwner;
  if (!review && pay === "pickup") return reserveForPickup(b, by);
  const pickup = new Date(b.pickupAt);
  // A reply is never promised while the branch is closed (see replyDeadline).
  const branch = rulesFor(await getPublicSettings(), b.location.slug);
  const deadline = review
    ? replyDeadline(now, pickup, settings.reviewHold, (t) => nextOpenAt(t, branch), (t) => isOpenAt(t, branch))
    : windowDeadline(now, pickup, settings.paymentWindow);
  const to = review ? "awaiting_review" : "awaiting_payment";
  const { error } = await createAdminClient().rpc("move_booking", {
    p_booking: b.id,
    p_to: to,
    p_by: by?.userId ?? b.customer.authUserId,
    p_reason: by ? `Booked by ${by.name}` : null,
    p_deadline: deadline.toISOString(),
  });
  if (error) return { ok: false, reason: error.message === "unavailable" ? "unavailable" : "generic" };

  const f = facts(b);
  const when = formatDayTime(deadline);
  const part = partText(b);
  const owner = { customer: b.customer.fullName, phone: displayPhone(b.customer.phone), deadline: when };
  await Promise.all(
    review
      ? [
          sendEmail({ ...customerEmails.requestReceived(f, { deadline: when }), template: "request_received", to: b.customer.email, bookingId: b.id, customerId: b.customer.id }),
          sendEmail({ ...ownerEmails.newRequest({ ...f, link: adminLink(b.code) }, { ...owner, rental: formatRs(b.rentalFee) }), template: "owner_new_request", to: ownerEmail(), bookingId: b.id }),
        ]
      : [
          sendEmail({ ...customerEmails.awaitingPayment(f, { deadline: when, advance: formatRs(b.advance), part }), template: "awaiting_payment", to: b.customer.email, bookingId: b.id, customerId: b.customer.id }),
          sendEmail({ ...ownerEmails.newBooking({ ...f, link: adminLink(b.code) }, { ...owner, advance: formatRs(b.advance), part }), template: "owner_new_booking", to: ownerEmail(), bookingId: b.id }),
        ],
  );
  return { ok: true };
}

/** Pay at pickup: confirmed at once with nothing paid; the whole rental is due at the counter. */
async function reserveForPickup(b: BookingView, by?: BookedBy): Promise<{ ok: true } | { ok: false; reason: "unavailable" | "generic" }> {
  const db = createAdminClient();
  // Nothing is paid before pickup, so no amount is due now (the counter collects the rental).
  const { error: e1 } = await db.from("bookings").update({ advance_amount: 0 }).eq("id", b.id).eq("status", "held");
  if (e1) return { ok: false, reason: "generic" };
  const { error } = await db.rpc("move_booking", { p_booking: b.id, p_to: "confirmed", p_by: by?.userId ?? b.customer.authUserId, p_reason: by ? `Booked by ${by.name}, pays at pickup` : "Pays at pickup" });
  if (error) return { ok: false, reason: error.message === "unavailable" ? "unavailable" : "generic" };

  const f = facts(b);
  const money = { balance: formatRs(b.rentalFee), deposit: depositText(b.depositTotal) };
  await Promise.all([
    sendEmail({ ...customerEmails.reserved(f, money), template: "reserved", to: b.customer.email, bookingId: b.id, customerId: b.customer.id }),
    sendEmail({
      ...ownerEmails.newBookingPayLater({ ...f, link: adminLink(b.code) }, { customer: b.customer.fullName, phone: displayPhone(b.customer.phone), rental: money.balance, deposit: money.deposit }),
      template: "owner_new_booking_pay_later",
      to: ownerEmail(),
      bookingId: b.id,
    }),
  ]);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Bank slip (owner decisions 20 and 23 Dec 2026): uploading a slip confirms the booking at once,
// reserves the gear and counts as paid. Nobody has to check it. If the money never comes, staff can
// say so later (rejectSlip), which adds a correcting entry. Only if the gear can't be reserved does
// the slip wait for staff (payment_review).
// ---------------------------------------------------------------------------

export function slipFolder(b: Pick<BookingView, "id">) {
  return `${b.id}/`;
}

/** Waiting for the bank transfer, or its time ran out while the customer was paying: their slip is still taken. */
export function takesSlip(b: Pick<BookingView, "status" | "events" | "payments">): boolean {
  if (b.status === "awaiting_payment") return true;
  return b.status === "expired" && b.events.some((e) => e.toStatus === "awaiting_payment") && !b.payments.some((p) => p.kind === "advance" && p.status !== "rejected");
}

/** A slip staff must decide on: the gear could not be booked, or the booking had already ended when the money came. */
export const slipNeedsStaff = (status: string) => ["payment_review", "expired", "cancelled"].includes(status);

export async function recordSlip(b: BookingView, path: string): Promise<{ ok: boolean }> {
  if (!path.startsWith(slipFolder(b)) || path.includes("..")) return { ok: false };
  // The other tab was first: this payment is already recorded.
  if (b.status === "confirmed" && paidSlip(b)) return { ok: true };
  if (b.status === "expired" && pendingSlip(b)) return { ok: true };
  if (!takesSlip(b)) return { ok: false };
  const db = createAdminClient();
  const confirm = () => db.rpc("move_booking", { p_booking: b.id, p_to: "confirmed", p_by: b.customer.authUserId, p_reason: "Paid by bank transfer, slip uploaded" });
  // One slip per payment due: two taps or two tabs at the same moment get the same id, and only the first is kept.
  const slip = { id: pendingSlip(b)?.id ?? stableId(b.id, "advance", b.payments.filter((p) => p.kind === "advance").length) };
  if (!pendingSlip(b)) {
    const { error } = await db.from("payments").insert({
      id: slip.id,
      booking_id: b.id,
      customer_id: b.customer.id,
      kind: "advance",
      method: "bank_transfer",
      amount: b.advance,
      status: "pending",
      reference: b.code,
      slip_path: path,
    });
    if (alreadyThere(error)) {
      await confirm();
      return { ok: true };
    }
    if (error) return { ok: false };
  }
  // Never book dates that have already begun: the money is then for staff to decide on.
  const tooLate = b.status === "expired" && new Date(b.pickupAt) <= new Date();
  const confirmed = tooLate ? { error: true } : await confirm();
  if (confirmed.error) {
    // The gear went to someone else. If the booking can't wait for staff either (its time ran out), the
    // slip stays on it as money to decide on: staff are told below, and it is on Today until they do.
    const review = await db.rpc("move_booking", { p_booking: b.id, p_to: "payment_review", p_by: b.customer.authUserId });
    // Shown as ended now, not when the timed job next runs: the page must not ask them to pay again.
    if (review.error) await db.rpc("move_booking", { p_booking: b.id, p_to: "expired", p_reason: "Payment came after the time ran out" });
  } else {
    // If this fails, loadBooking settles it the next time the booking is opened.
    await countSlipAsPaid(slip.id);
  }
  const f = facts(b);
  await Promise.all([
    !confirmed.error &&
      sendEmail({
        ...customerEmails.slipReceived(f, { paid: formatRs(b.advance), deposit: depositText(b.depositTotal), balance: formatRs(b.rentalFee - b.advance) }),
        template: "slip_received",
        to: b.customer.email,
        bookingId: b.id,
        customerId: b.customer.id,
      }),
    sendEmail({
      ...(confirmed.error ? ownerEmails.slipToCheck : ownerEmails.slipUploaded)({ ...f, link: adminLink(b.code) }, { customer: b.customer.fullName, amount: formatRs(b.advance) }),
      template: confirmed.error ? "owner_slip_to_check" : "owner_slip_uploaded",
      to: ownerEmail(),
      bookingId: b.id,
    }),
  ]);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Cancelling by the customer
// ---------------------------------------------------------------------------

export const CUSTOMER_CANCELLABLE: BookingStatus[] = ["awaiting_review", "awaiting_payment", "payment_review", "confirmed"];

/**
 * The cancellation rule agreed when the booking was made; a later change in Settings is for new
 * bookings. The switch is different: while the fee is off, everybody gets everything back.
 */
export function agreedCancellation(b: Pick<BookingView, "priceSnapshot">, settings: Pick<BookingSettings, "cancellation" | "cancellationFeeOn">): CancellationTier[] {
  if (settings.cancellationFeeOn === false) return NO_CANCELLATION_FEE;
  const saved = b.priceSnapshot?.cancellation;
  return Array.isArray(saved) && saved.length ? (saved as CancellationTier[]) : settings.cancellation;
}

export function refundIfCancelled(b: BookingView, settings: BookingSettings, now = new Date()) {
  const paid = paidAdvance(b);
  const percent = customerRefundPercent(agreedCancellation(b, settings), hoursBefore(now, new Date(b.pickupAt)));
  return { paid, percent, amount: refundAmount(paid, percent), slip: Boolean(pendingSlip(b) ?? paidSlip(b)) };
}

/** What goes back when the shop cancels: the share agreed when the booking was made, or everything while the cancellation fee is off. */
export function refundIfWeCancel(b: BookingView, settings: Pick<BookingSettings, "refundByUs"> & Partial<Pick<BookingSettings, "cancellationFeeOn">>) {
  const paid = paidAdvance(b);
  const saved = b.priceSnapshot?.refund_by_us;
  const percent = settings.cancellationFeeOn !== false && typeof saved === "number" ? saved : settings.refundByUs;
  return { paid, percent, amount: refundAmount(paid, percent) };
}

/**
 * Cancels a booking and records what goes back, once: whoever cancels (two tabs, the customer and
 * the shop at the same moment), the refund has the same id, so the database keeps one.
 * `first` is false for the one whose refund was already there: they send no emails.
 */
export async function cancelAndRefund(b: BookingView, by: { userId: string | null; reason: string }, refund: { amount: number; note: string; recordedBy?: string }): Promise<{ error?: string; first: boolean }> {
  const db = createAdminClient();
  const { error } = await db.rpc("move_booking", { p_booking: b.id, p_to: "cancelled", p_by: by.userId, p_reason: by.reason });
  if (error) return { error: error.message, first: false };
  freeAlertsSoon(b.items.map((i) => i.productId));
  if (refund.amount <= 0) return { first: true };
  // Money owed back: a pending refund the owner confirms once it is sent.
  const { error: re } = await db.from("payments").insert({
    id: stableId(b.id, "refund", "cancelled"),
    booking_id: b.id,
    customer_id: b.customer.id,
    kind: "refund",
    method: "bank_transfer",
    amount: refund.amount,
    status: "pending",
    reference: b.code,
    note: refund.note,
    recorded_by: refund.recordedBy ?? null,
  });
  if (re && !alreadyThere(re)) return { error: re.message, first: false };
  return { first: !re };
}

export async function cancelByCustomer(b: BookingView, settings: BookingSettings): Promise<{ ok: boolean; refund: number }> {
  if (!CUSTOMER_CANCELLABLE.includes(b.status)) return { ok: false, refund: 0 };
  const r = refundIfCancelled(b, settings);
  const done = await cancelAndRefund(b, { userId: b.customer.authUserId, reason: "Cancelled by customer" }, { amount: r.amount, note: `Customer cancelled: ${r.percent}% of ${formatRs(r.paid)} advance` });
  if (done.error) return { ok: false, refund: 0 };
  if (!done.first) return { ok: true, refund: r.amount };
  const f = facts(b);
  const refundStr = r.amount > 0 ? formatRs(r.amount) : null;
  await Promise.all([
    sendEmail({ ...customerEmails.cancelled(f, { refund: r.amount, refundText: refundText(refundStr) }), template: "cancelled", to: b.customer.email, bookingId: b.id, customerId: b.customer.id }),
    sendEmail({
      ...ownerEmails.cancelled({ ...f, link: adminLink(b.code) }, { customer: b.customer.fullName, refund: r.slip ? `${refundStr ?? "Rs 0"} (paid by bank slip: check the money reached your bank before sending any back)` : (refundStr ?? "Rs 0") }),
      template: "owner_cancelled",
      to: ownerEmail(),
      bookingId: b.id,
    }),
  ]);
  return { ok: true, refund: r.amount };
}
