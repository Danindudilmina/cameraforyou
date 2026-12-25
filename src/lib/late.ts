import { plural } from "@/i18n/fill";

type Words = { hours: { one: string; other: string }; days: { one: string; other: string } };

/** How late something is, in the largest whole unit: "3 hours late", "1 day late". Under an hour counts as one. */
export function lateBy(due: Date, now: Date, words: Words): string {
  const hours = Math.max(1, Math.floor((now.getTime() - due.getTime()) / 3_600_000));
  return hours < 24 ? plural(words.hours, hours) : plural(words.days, Math.floor(hours / 24));
}
