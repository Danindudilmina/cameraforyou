import { en, type Messages } from "./messages/en";
import { si } from "./messages/si";
import { ta } from "./messages/ta";
import { defaultLocale, type DeepPartial, type Locale } from "./types";

export { locales, defaultLocale, type Locale } from "./types";
export type { Messages } from "./messages/en";

const partials: Record<Locale, DeepPartial<Messages>> = { en, si, ta };

function merge<T>(base: T, over: DeepPartial<T> | undefined): T {
  if (!over) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const key of Object.keys(over) as (keyof T & string)[]) {
    const b = (base as Record<string, unknown>)[key];
    const o = (over as Record<string, unknown>)[key];
    out[key] = typeof b === "object" && b !== null && !Array.isArray(b) ? merge(b, o as DeepPartial<typeof b>) : (o ?? b);
  }
  return out as T;
}

/** All interface text for a language, with English filling any gaps. */
export function getMessages(locale: Locale = defaultLocale): Messages {
  return locale === "en" ? en : merge<Messages>(en, partials[locale]);
}
