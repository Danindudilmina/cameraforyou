/**
 * The customer's chosen pickup place (spec change, 16 Dec 2026: Moratuwa, Bambalapitiya, Galle,
 * each with its own gear). Kept in a cookie next to the dates. The server checks it against the
 * active places every time it reads it; anything unknown means the main place.
 */
export const PLACE_COOKIE = "cfy_place";
export const MAIN_PLACE = "moratuwa";

export type Place = { slug: string; name: string; mapUrl?: string | null };

export function pickPlace(raw: string | undefined | null, places: readonly Place[]): Place {
  return places.find((p) => p.slug === raw) ?? places.find((p) => p.slug === MAIN_PLACE) ?? places[0] ?? { slug: MAIN_PLACE, name: "Moratuwa" };
}
