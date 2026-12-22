/*
 * The way someone walked through the site in this browser tab, so "Back" returns to where they
 * really came from (Notifications, Today, a filtered list) and not always to the same page.
 */

/** Forms and one-time steps: never a place to go back to. */
const PASSING = /^\/admin\/.+\/(new|pickup|return)$|^\/(checkout|booking|q)(\/|$)/;
/** One-time messages and scanned codes: going back must not show or run them again. */
const ONCE = ["done", "saved", "created", "code", "scan"];
const MAX = 20;

export const pathOf = (url: string) => url.split(/[?#]/)[0];
const areaOf = (url: string) => /^\/admin(\/|$)/.test(url);

export function cleanUrl(path: string, search: string): string {
  const q = new URLSearchParams(search);
  for (const k of ONCE) q.delete(k);
  return q.size ? `${path}?${q}` : path;
}

/**
 * Going back cuts the trail to that page. Opening a page (also one seen earlier) puts it last, so Back
 * returns to where it was opened from this time. Each page is in the trail once: Back never goes round in circles.
 */
export function step(trail: string[], url: string, back = false): string[] {
  const path = pathOf(url);
  if (PASSING.test(path)) return trail;
  const i = trail.findIndex((u) => pathOf(u) === path);
  const before = back && i >= 0 ? trail.slice(0, i) : trail.filter((u) => pathOf(u) !== path);
  return [...before, url].slice(-MAX);
}

/** The page before `path`, in the same part of the site (admin or customer). */
export function previousOf(trail: string[], path: string): string | null {
  const i = trail.findIndex((u) => pathOf(u) === path);
  const before = i >= 0 ? trail.slice(0, i) : trail;
  return before.findLast((u) => areaOf(u) === areaOf(path)) ?? null;
}
