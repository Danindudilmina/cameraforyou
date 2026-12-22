/*
 * Cover photos found in free photo libraries (scripts/covers.mjs), kept in the settings table under
 * "cover:<product id>": up to 3 options, what the owner decided, and each photo's source, creator and
 * licence. Customers see a photo only once the owner taps "Use this"; its credit is found by its path.
 */
export const COVER_KEY = "cover:";

export type CoverOption = {
  path: string;
  width: number;
  height: number;
  note: string | null;
  library: string;
  title: string;
  source: string;
  creator: string;
  licence: string;
  licenceUrl: string | null;
  edited: boolean;
};
/** choose = waiting for the owner; used = one was approved; own_photo = needs the owner's own photo. */
export type Cover = { status: "choose" | "used" | "own_photo"; options: CoverOption[] };

export type PhotoCredit = Pick<CoverOption, "source" | "creator" | "licence" | "licenceUrl" | "edited">;

const link = (v: unknown) => (typeof v === "string" && /^https:\/\//.test(v) ? v : null);

/** Reads a saved cover; anything unexpected is dropped, and links must be https. */
export function readCover(value: unknown): Cover | null {
  const v = value as Partial<Cover> | null;
  if (!v || !["choose", "used", "own_photo"].includes(v.status ?? "") || !Array.isArray(v.options)) return null;
  const options = v.options
    .filter((o) => typeof o?.path === "string" && /^products\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/.test(o.path) && link(o.source) && typeof o.licence === "string")
    .slice(0, 3)
    .map((o) => ({ ...o, creator: String(o.creator ?? ""), licenceUrl: link(o.licenceUrl), edited: o.edited !== false }));
  return { status: v.status!, options };
}

/** Credits by photo path, for every photo that came from a library. */
export function creditsByPath(values: unknown[]): Map<string, PhotoCredit> {
  const out = new Map<string, PhotoCredit>();
  for (const v of values)
    for (const o of readCover(v)?.options ?? []) out.set(o.path, { source: o.source, creator: o.creator, licence: o.licence, licenceUrl: o.licenceUrl, edited: o.edited });
  return out;
}
