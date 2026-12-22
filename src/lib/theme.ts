/** Light / Dark / Auto, saved on this device only. Auto follows the phone's own setting. Browser only. */
export const THEME_KEY = "cfy_theme";
export type ThemeChoice = "auto" | "light" | "dark";

/** Sent when the choice changes, so the header button and the Theme row stay in step. */
export const THEME_EVENT = "cfy-theme";

export function readTheme(): ThemeChoice {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {}
  return "auto";
}

export function saveTheme(c: ThemeChoice) {
  try {
    if (c === "auto") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, c);
  } catch {}
  const root = document.documentElement;
  if (c === "auto") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", c);
  window.dispatchEvent(new CustomEvent<ThemeChoice>(THEME_EVENT, { detail: c }));
}

/** What is on screen now, whether chosen here or followed from the phone. */
export function isDarkNow() {
  const set = document.documentElement.getAttribute("data-theme");
  return set ? set === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
}
