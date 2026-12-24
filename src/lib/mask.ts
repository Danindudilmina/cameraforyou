/*
 * What Account shows of a customer found by number alone (owner, 24 Dec 2026): enough for them to
 * recognise themselves, not enough for a stranger who typed the number to learn who it is. The dots
 * are always four, so they don't give away the length.
 */
const DOTS = "••••";
/** Shared by so many people that they say nothing about one person. */
const COMMON = ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "live.com"];

const first = (s: string) => [...s][0] ?? "";

export function maskName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => first(w).toUpperCase() + DOTS)
    .join(" ");
}

export function maskEmail(email: string | null): string {
  const [user = "", domain = ""] = (email ?? "").toLowerCase().split("@");
  if (!user || !domain) return "";
  return `${first(user)}${DOTS}@${COMMON.includes(domain) ? domain : DOTS}`;
}
