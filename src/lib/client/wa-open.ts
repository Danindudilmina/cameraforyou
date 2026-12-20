/*
 * Admin WhatsApp buttons. On a phone or tablet they open the WhatsApp app. On a computer they no
 * longer open WhatsApp Web (owner decision 20 Dec 2026, after two restrictions): they show a QR code
 * to scan with the shop phone, so the chat opens in the WhatsApp app there. The business number stays
 * on one device. Staff still press send themselves; nothing is sent automatically.
 */

export const WA_PHONE_EVENT = "cfy-wa-on-phone";

/** https://wa.me/94771234567?text=… → https://web.whatsapp.com/send?phone=94771234567&text=… */
export function waWebUrl(href: string): string {
  try {
    const u = new URL(href);
    if (u.hostname !== "wa.me") return href;
    const web = new URL("https://web.whatsapp.com/send");
    web.searchParams.set("phone", u.pathname.replace(/\D/g, ""));
    const text = u.searchParams.get("text");
    if (text) web.searchParams.set("text", text);
    return web.toString();
  } catch {
    return href;
  }
}

/** A computer (not a phone or tablet, including iPads that call themselves a Mac). */
export function isComputer(ua: string, touchPoints: number): boolean {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return false;
  if (/Macintosh/.test(ua) && touchPoints > 1) return false;
  return true;
}

/** Call from a WhatsApp link's onClick: on a computer, shows the "scan with your phone" sheet instead. */
export function openWhatsApp(e: { preventDefault(): void }, href: string): void {
  if (typeof window === "undefined" || !isComputer(navigator.userAgent, navigator.maxTouchPoints ?? 0)) return;
  e.preventDefault();
  window.dispatchEvent(new CustomEvent(WA_PHONE_EVENT, { detail: href }));
}

/** The message typed into a wa.me link, for "Copy message". */
export function waText(href: string): string {
  try {
    return new URL(href).searchParams.get("text") ?? "";
  } catch {
    return "";
  }
}
