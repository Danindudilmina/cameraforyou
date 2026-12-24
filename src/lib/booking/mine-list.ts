/** The bookings a device holds the private key of, as kept in its cookies: "code~key.code~key". */
export type MineEntry = { code: string; k: string };
export const MAX_MINE = 30;

export function parseMine(raw: string | null | undefined): MineEntry[] {
  return (raw ?? "")
    .split(".")
    .map((s) => s.split("~"))
    .filter(([code, k]) => /^CFY-[A-Z2-9]{4,6}$/.test(code ?? "") && /^[A-Za-z0-9_-]{20,100}$/.test(k ?? ""))
    .map(([code, k]) => ({ code, k }));
}

export const serializeMine = (list: MineEntry[]) => list.map((e) => `${e.code}~${e.k}`).join(".");

/** Both lists as one, the first list's entries first, each booking once. */
export function mergeMine(first: MineEntry[], then: MineEntry[]): MineEntry[] {
  const seen = new Set<string>();
  return [...first, ...then].filter((e) => !seen.has(e.code) && seen.add(e.code)).slice(0, MAX_MINE);
}
