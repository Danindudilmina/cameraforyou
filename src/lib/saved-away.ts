/*
 * Saved gear put aside by "Remove your details" (owner, 24 Dec 2026): it comes back when the same
 * number is entered on the same device. Kept under a tag only our server can make from the number,
 * so the number itself does not stay on a shared device.
 */
const MAX_PEOPLE = 5;
const MAX_ITEMS = 200;
type Away = [tag: string, ids: string[]][];

function parse(raw: string | null): Away {
  try {
    const v: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(v)) return [];
    return v.filter((e): e is [string, string[]] => Array.isArray(e) && typeof e[0] === "string" && Array.isArray(e[1]) && e[1].every((x) => typeof x === "string"));
  } catch {
    return [];
  }
}

const join = (a: string[], b: string[]) => [...new Set([...a, ...b])].slice(0, MAX_ITEMS);

export function putAside(raw: string | null, tag: string, ids: string[]): string {
  const all = parse(raw);
  const before = all.find(([t]) => t === tag)?.[1] ?? [];
  return JSON.stringify([[tag, join(ids, before)], ...all.filter(([t]) => t !== tag)].slice(0, MAX_PEOPLE));
}

/** The list with this person's gear added, and what stays aside. Null when nothing of theirs is here. */
export function takeBack(raw: string | null, tag: string, current: string[]): { saved: string[]; away: string } | null {
  const all = parse(raw);
  const theirs = all.find(([t]) => t === tag)?.[1];
  if (!theirs?.length) return null;
  return { saved: join(current, theirs), away: JSON.stringify(all.filter(([t]) => t !== tag)) };
}
