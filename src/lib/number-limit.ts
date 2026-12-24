/*
 * "Have you booked before?" can be asked for a few numbers only, so nobody can run through a long
 * list to find out who our customers are (owner, 24 Dec 2026). Counts different numbers: asking
 * about the same number again (Account, then checkout) is free. Kept in this server's memory, so it
 * slows guessing down but is not a hard lock (a restart clears it). Many phones can share one mobile-network address,
 * which is why the limit is not lower.
 */
export const MAX_NUMBERS = 15;
export const WINDOW_MS = 10 * 60_000;
const MAX_VISITORS = 5000;

export function createNumberLimit(max = MAX_NUMBERS, windowMs = WINDOW_MS) {
  const seen = new Map<string, Map<string, number>>();
  /** True when this visitor may ask about this number now. */
  return function allow(visitor: string, phone: string, now = Date.now()): boolean {
    const numbers = new Map([...(seen.get(visitor) ?? [])].filter(([, at]) => now - at < windowMs));
    if (!numbers.has(phone)) {
      if (numbers.size >= max) return false;
      numbers.set(phone, now);
    }
    // Newest at the end, so the visitor dropped when the list is full is the one seen longest ago.
    seen.delete(visitor);
    seen.set(visitor, numbers);
    if (seen.size > MAX_VISITORS) seen.delete(seen.keys().next().value!);
    return true;
  };
}
