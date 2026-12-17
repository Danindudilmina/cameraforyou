/**
 * Search words as saved for Reports: lower case, single spaces, at most 80 characters. Anything
 * that looks like contact details (an email address, or a run of 7 or more digits such as a phone
 * number) is removed, so nothing personal is kept. Returns null when nothing useful is left.
 */
export function cleanSearchWords(raw: string): string | null {
  const s = raw
    .toLowerCase()
    .replace(/\S+@\S+/g, " ")
    .replace(/(?:\+?\d[\s-]?){7,}/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .trim();
  return s.length >= 2 ? s : null;
}

export type SearchRow = { words: string; results: number; available: number | null };

/**
 * "Most searched but unavailable": searches where we had nothing, or nothing free for the dates.
 * Grouped by words, most searched first.
 */
export function unavailableSearches(rows: SearchRow[]): { words: string; times: number; noGear: number; bookedOut: number }[] {
  const by = new Map<string, { words: string; times: number; noGear: number; bookedOut: number }>();
  for (const r of rows) {
    const noGear = r.results === 0;
    const bookedOut = !noGear && r.available === 0;
    if (!noGear && !bookedOut) continue;
    const g = by.get(r.words) ?? { words: r.words, times: 0, noGear: 0, bookedOut: 0 };
    g.times++;
    if (noGear) g.noGear++;
    else g.bookedOut++;
    by.set(r.words, g);
  }
  return [...by.values()].sort((a, b) => b.times - a.times || a.words.localeCompare(b.words));
}
