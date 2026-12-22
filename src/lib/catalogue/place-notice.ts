import type { Messages } from "@/i18n";
import { fill, plural } from "@/i18n/fill";
import { MAIN_PLACE, type Place } from "./place";

/*
 * Shared stock (owner decision, 23 Dec 2026): every place offers all the gear, which is kept at the
 * main place and carried to the others. Each place therefore needs some notice, set in Settings
 * ("place_notice_hours"). The database keeps the same time free between bookings at two places
 * (supabase/migrations/20261231000100_shared_stock.sql).
 */
export type PlaceNotice = Record<string, number>;

/** Hours needed before a pickup at this place. Nothing saved yet: a day, or none at the main place. */
export function noticeHours(notice: PlaceNotice, slug: string): number {
  return notice[slug] ?? (slug === MAIN_PLACE ? 0 : 24);
}

export function tooSoonForPlace(notice: PlaceNotice, slug: string, pickup: Date, now = new Date()): boolean {
  const hours = noticeHours(notice, slug);
  return hours > 0 && pickup.getTime() - now.getTime() < hours * 3_600_000;
}

/** "For pickup at Galle, book at least 1 day ahead. Choose a later time, or collect from Moratuwa." */
export function placeNoticeText(t: Messages, notice: PlaceNotice, place: Place, places: readonly Place[]): string {
  const hours = noticeHours(notice, place.slug);
  const time = hours % 24 === 0 ? plural(t.common.days, hours / 24) : plural(t.common.hours, hours);
  const main = places.find((p) => p.slug === MAIN_PLACE && p.slug !== place.slug);
  return main ? fill(t.site.placeNotice, { place: place.name, time, main: main.name }) : fill(t.site.placeNoticeOnly, { place: place.name, time });
}

/** The switch and hours from the settings rows. No hours row means the database update hasn't run yet: off. */
export function readShared(settings: Record<string, unknown>): { sharedStock: boolean; placeNotice: PlaceNotice } {
  const hours = settings.place_notice_hours as PlaceNotice | undefined;
  return { sharedStock: Boolean(hours) && (settings.features as { shared_stock?: boolean } | undefined)?.shared_stock === true, placeNotice: hours ?? {} };
}
