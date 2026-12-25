/*
 * What a scanned or typed code means (docs/addon-qr-whatsapp.md, Part A).
 * - A unit's QR label:   https://<site>/q/<10 random letters and digits>
 * - The short code printed beside it, for scratched labels: U-0042
 * - The QR on a customer's booking page: https://<site>/admin/scan?code=CFY-7K4M
 *   (before 25 Dec 2026: https://<site>/admin/bookings/CFY-7K4M, still read)
 * Used on the phone (to ignore junk at once) and on the server (which decides everything).
 */

export type ScanTarget =
  | { kind: "label"; code: string }
  | { kind: "short"; code: string }
  | { kind: "booking"; code: string };

const LABEL = /^[A-HJ-NP-Z2-9]{10}$/;
const BOOKING = /^CFY-[A-HJ-NP-Z2-9]{4,6}$/;

export function parseScan(raw: string): ScanTarget | null {
  const text = raw.trim();
  if (!text || text.length > 300) return null;

  // Links: only the path matters (TEST labels carry the test address, final ones cameraforyou.lk).
  if (/^https?:\/\//i.test(text)) {
    let path: string;
    let code: string;
    try {
      const u = new URL(text);
      path = u.pathname;
      code = (u.searchParams.get("code") ?? "").toUpperCase();
    } catch {
      return null;
    }
    const q = path.match(/^\/q\/([A-Za-z0-9]{10})\/?$/i);
    if (q && LABEL.test(q[1].toUpperCase())) return { kind: "label", code: q[1].toUpperCase() };
    const b = path.match(/^\/admin\/bookings\/(CFY-[A-Za-z0-9]{4,6})(?:\/.*)?$/i);
    if (/^\/admin\/scan\/?$/i.test(path) && BOOKING.test(code)) return { kind: "booking", code };
    if (b && BOOKING.test(b[1].toUpperCase())) return { kind: "booking", code: b[1].toUpperCase() };
    return null;
  }

  // Typed by hand: be forgiving about spaces, dashes and lower case.
  const plain = text.toUpperCase().replace(/\s+/g, "");
  const short = plain.match(/^U-?(\d{1,6})$/);
  if (short) return { kind: "short", code: `U-${short[1].padStart(4, "0")}` };
  if (BOOKING.test(plain)) return { kind: "booking", code: plain };
  const bare = plain.replace(/-/g, "");
  if (LABEL.test(bare)) return { kind: "label", code: bare };
  return null;
}

/** The link inside a unit's QR. */
export function labelUrl(site: string, code: string): string {
  return `${site.replace(/\/$/, "")}/q/${code}`;
}

/** Final labels need the real address inside the QR, so they wait until cameraforyou.lk is live. */
export function finalLabelsAllowed(site: string, siteLive: boolean): boolean {
  return siteLive && /^https:\/\/(www\.)?cameraforyou\.lk$/.test(site.replace(/\/$/, ""));
}
