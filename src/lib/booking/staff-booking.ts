import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAvailability, getCatalogue, getPlaceProductIds, getPlaces, getPublicSettings, priceFor, rulesFor } from "@/lib/catalogue/data";
import { checkDates, parseDates, pickupAt, returnAt, type ChosenDates } from "@/lib/catalogue/dates";
import { getKits, kitFree } from "@/lib/catalogue/kits";
import { chargedDays } from "@/lib/rental-days";
import { rentalPrice } from "@/lib/pricing";
import { getFeatures } from "@/lib/features";
import { formatDayTime } from "@/lib/format";
import { stableId } from "@/lib/stable-id";
import { findCustomerByPhone, findOrCreateCustomer } from "@/lib/customer";
import { kitLineId, parseCart, serializeCart, type CartLine } from "./cart";
import { getBookingSettings, quoteCart } from "./quote";
import { hoursBefore, normalizePhone } from "./rules";
import { holdGear, isNewCustomer, loadBooking, quoteProblem, submitBooking, type BookedBy } from "./service";

/*
 * Staff book for someone on the phone or at the counter (owner, 25 Dec 2026). Same prices, same gear
 * reservations and same double-booking protection as the customer site. The differences: nothing comes from the
 * browser's cookies, a short-notice pickup is allowed (staff know if the gear is ready; the page
 * warns them), and the caller needs no email or WhatsApp tick. Callers check the staff role.
 */

/** A customer at the counter may be served in the half hour that has already started. */
const JUST_STARTED = 30 * 60_000;

export type DateProblem = NonNullable<ReturnType<typeof checkDates>> | "place";
export type GearRow = {
  /** Cart id: the product's, or "k" + the kit's. */
  id: string;
  name: string;
  /** Extra words the search box also matches. */
  words: string;
  total: number;
  free: number;
  nextFree: string | null;
};
export type StaffGear = { ok: true; days: number; hoursAhead: number; notice: { known: number; new: number }; gear: GearRow[] } | { ok: false; reason: DateProblem };

/** Dates like "2026-12-26T09:00~2026-12-28T09:00" for an open branch, or why not. */
async function readDates(raw: string, placeSlug: string): Promise<{ dates: ChosenDates } | { reason: DateProblem }> {
  const [places, settings] = await Promise.all([getPlaces(), getPublicSettings()]);
  if (!places.some((p) => p.slug === placeSlug)) return { reason: "place" };
  const dates = parseDates(raw);
  if (!dates) return { reason: "order" };
  const reason = checkDates(dates, rulesFor(settings, placeSlug), new Date(Date.now() - JUST_STARTED));
  return reason ? { reason } : { dates };
}

/** Everything kept at the branch with its price for these dates: free gear first, then what is booked. */
export async function staffGear(rawDates: string, placeSlug: string): Promise<StaffGear> {
  const r = await readDates(rawDates, placeSlug);
  if ("reason" in r) return { ok: false, reason: r.reason };
  const { dates } = r;
  const [catalogue, here, availability, shop, settings, features] = await Promise.all([
    getCatalogue(),
    getPlaceProductIds(placeSlug),
    getAvailability(dates, placeSlug),
    getPublicSettings(),
    getBookingSettings(),
    getFeatures(),
  ]);
  const days = chargedDays(pickupAt(dates), returnAt(dates), settings.graceHours);
  const kept = new Set(here);
  const gear: GearRow[] = catalogue.products
    .filter((p) => kept.has(p.id))
    .map((p) => {
      const a = availability.get(p.id);
      return {
        id: p.id,
        name: p.name,
        words: [p.brandName, ...p.searchTerms].filter(Boolean).join(" "),
        total: priceFor(p, dates, shop).total,
        free: a?.freeUnits ?? 0,
        nextFree: a?.nextFree ? formatDayTime(new Date(a.nextFree)) : null,
      };
    });
  const kits: GearRow[] = (features.kits ? await getKits() : [])
    .filter((k) => k.items.every((i) => kept.has(i.product.id)))
    .map((k) => ({
      id: kitLineId(k.id),
      name: k.name,
      words: k.items.map((i) => i.product.name).join(" "),
      total: rentalPrice(k.dailyPrice, days, k.discountTiers ?? settings.discounts).total,
      free: kitFree(k, availability),
      nextFree: null,
    }));
  const rows = [...gear, ...kits].sort((a, b) => Number(b.free > 0) - Number(a.free > 0) || a.name.localeCompare(b.name));
  return { ok: true, days, hoursAhead: hoursBefore(new Date(), pickupAt(dates)), notice: { known: settings.minNoticeVerified, new: settings.minNoticeNew }, gear: rows };
}

export type StaffCustomer = { ok: false } | { ok: true; known: { name: string; isNew: boolean; flag: "none" | "needs_approval" | "do_not_rent" } | null };

/** Who has this WhatsApp number. ok: false when it isn't a phone number. */
export async function staffFindCustomer(raw: string): Promise<StaffCustomer> {
  const phone = normalizePhone(raw.slice(0, 30));
  if (!phone) return { ok: false };
  const c = await findCustomerByPhone(phone);
  return { ok: true, known: c && { name: c.fullName, isNew: isNewCustomer(c), flag: c.flag } };
}

export type StaffBookingInput = { dates: string; place: string; items: CartLine[]; phone: string; name: string; expected: number };
export type StaffBookingResult =
  | { ok: true; code: string; waiting: boolean }
  | { ok: false; reason: DateProblem | "phone" | "name" | "blocked" | "empty" | "unavailable" | "generic"; item?: string }
  | { ok: false; reason: "price"; total: number };

const JUST_NOW = 2 * 60_000;

/**
 * The same number, place, dates and gear booked by staff in the last two minutes. `id` is the id for
 * a new one: two taps at the same moment work out the same id, and the database keeps the first.
 */
async function justBooked(phone: string, place: string, dates: ChosenDates, cart: CartLine[]): Promise<{ found: Extract<StaffBookingResult, { ok: true }> | null; id: string }> {
  const gear = cart.map((l) => `${l.id}:${l.qty}`).sort().join(",");
  const from = pickupAt(dates).toISOString();
  const to = returnAt(dates).toISOString();
  const { data, error } = await createAdminClient()
    .from("bookings")
    .select("id, code, status, created_at, customers!inner (phone)")
    .eq("customers.phone", phone)
    .eq("pickup_at", from)
    .eq("return_at", to)
    .order("created_at");
  if (error) throw new Error(error.message);
  const ids = (data ?? []).map((_, n) => stableId("staff booking", phone, place, from, to, gear, n));
  const last = (data ?? []).findLast((b) => ids.includes(b.id) && Date.now() - new Date(b.created_at).getTime() < JUST_NOW && !["expired", "cancelled", "rejected"].includes(b.status));
  return {
    // "held": the other tap is still finishing it.
    found: last ? { ok: true, code: last.code, waiting: last.status === "awaiting_review" } : null,
    id: stableId("staff booking", phone, place, from, to, gear, (data ?? []).length),
  };
}

export async function staffBook(input: StaffBookingInput, by: BookedBy): Promise<StaffBookingResult> {
  const r = await readDates(input.dates, input.place);
  if ("reason" in r) return { ok: false, reason: r.reason };
  const phone = normalizePhone(input.phone.slice(0, 30));
  if (!phone) return { ok: false, reason: "phone" };
  let customer = await findCustomerByPhone(phone);
  if (customer?.flag === "do_not_rent") return { ok: false, reason: "blocked" };
  // The same limits as a customer's cart: real ids, up to 5 of each.
  const cart = parseCart(serializeCart(input.items));
  if (!cart.length) return { ok: false, reason: "empty" };

  // Book tapped twice (or sent again after a slow answer): the same booking, not a second one.
  const twin = await justBooked(phone, input.place, r.dates, cart);
  if (twin.found) return twin.found;

  const settings = await getBookingSettings();
  const quote = await quoteCart(cart, r.dates, settings, input.place);
  // Something was hidden or removed meanwhile: never book less than staff read out.
  if (quote.lines.length + quote.kits.length !== cart.length) return { ok: false, reason: "unavailable" };
  const problem = quoteProblem(quote);
  // Not free because the first tap has just taken it.
  if (problem?.reason === "unavailable") {
    const again = await justBooked(phone, input.place, r.dates, cart);
    if (again.found) return again.found;
  }
  if (problem) return { ok: false, reason: problem.reason === "unavailable" ? "unavailable" : "empty", item: problem.name };
  // The caller was told another price: show the new one before booking.
  if (quote.rentalFee !== input.expected) return { ok: false, reason: "price", total: quote.rentalFee };

  const name = input.name.trim().replace(/\s+/g, " ").slice(0, 100);
  if (!customer) {
    if (name.length < 3) return { ok: false, reason: "name" };
    customer = await findOrCreateCustomer({ fullName: name, phone, email: null, whatsapp: false });
  }

  const held = await holdGear(customer, { dates: r.dates, placeSlug: input.place, quote, settings, purpose: null, note: null, id: twin.id });
  if (!held.ok && (held.reason === "same" || held.reason === "unavailable")) {
    const again = await justBooked(phone, input.place, r.dates, cart);
    if (again.found) return again.found;
  }
  if (!held.ok) return { ok: false, reason: held.reason === "unavailable" ? "unavailable" : "generic", item: held.name };
  const db = createAdminClient();
  await db.from("bookings").update({ created_by: by.userId }).eq("id", held.id);
  const b = await loadBooking(held.code);
  const sent = b ? await submitBooking(b, settings, "pickup", by) : ({ ok: false, reason: "generic" } as const);
  if (!sent.ok) {
    // Never leave gear held by a booking nobody can see.
    await db.rpc("move_booking", { p_booking: held.id, p_to: "expired", p_by: by.userId, p_reason: "Staff booking was not finished" });
    return { ok: false, reason: sent.reason === "unavailable" ? "unavailable" : "generic" };
  }
  const { data: now } = await db.from("bookings").select("status").eq("id", held.id).single();
  return { ok: true, code: held.code, waiting: now?.status === "awaiting_review" };
}
