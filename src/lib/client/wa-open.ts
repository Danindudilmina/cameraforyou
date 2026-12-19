/*
 * Admin WhatsApp buttons (owner decision 20 Dec 2026): on a computer they open WhatsApp Web, on a
 * phone or tablet the WhatsApp app (WhatsApp Web doesn't work in phone browsers). Staff still press
 * send themselves: this only opens the chat with the message typed in, nothing is sent automatically.
 */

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

/** Call from a WhatsApp link's onClick: on a computer, opens WhatsApp Web in one reused tab instead. */
export function openWhatsApp(e: { preventDefault(): void }, href: string): void {
  if (typeof window === "undefined" || !isComputer(navigator.userAgent, navigator.maxTouchPoints ?? 0)) return;
  e.preventDefault();
  window.open(waWebUrl(href), "cfy-whatsapp-web");
}
