/*
 * Reviews (spec 12): only a customer whose booking is closed can write one, once per booking,
 * and nothing shows until the owner approves it. Shown with the first name only. Never invented.
 */

export const REVIEW_MAX = 1000;

/** First name only, for showing in public. */
export function firstName(fullName: string): string {
  const first = fullName.replace(/\(DEMO\)/gi, "").trim().split(/\s+/)[0] ?? "";
  return first.slice(0, 30) || "Customer";
}

/** "Sony A7 III, Sigma 35mm" (at most 3 items, then "+2 more"). */
export function gearSummary(names: string[]): string {
  const unique = [...new Set(names.map((n) => n.replace(/\s*\(DEMO\)\s*/gi, " ").trim()))];
  return unique.length <= 3 ? unique.join(", ") : `${unique.slice(0, 3).join(", ")} +${unique.length - 3} more`;
}

/** Tidies the text: trims, keeps paragraph breaks, removes links (no spam in public reviews). */
export function cleanReviewBody(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/https?:\/\/\S+|www\.\S+/gi, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, REVIEW_MAX);
}

export function validRating(n: unknown): n is 1 | 2 | 3 | 4 | 5 {
  return Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 5;
}
