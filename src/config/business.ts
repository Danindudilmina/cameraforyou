/**
 * Fixed business facts from docs/spec.md section 1.
 * Rules that the owner can change (opening hours, deposits, discounts...) live in the
 * database `settings` table, not here.
 */
export const business = {
  name: "Camera For You",
  phoneE164: "+94767003456",
  phoneDisplay: "076 700 3456",
  whatsappNumber: "94767003456",
  email: "cameraforyou.lk@gmail.com",
  siteUrl: "https://cameraforyou.lk",
  instagram: "https://www.instagram.com/cameraforyou.lk",
  tiktok: "https://www.tiktok.com/@cameraforyou.lk",
  area: "Moratuwa, Sri Lanka",
  /** Google Maps link to the pickup point. Not known yet: the map link stays hidden until the owner gives it. */
  mapUrl: null as string | null,
};

/** One-tap WhatsApp link with a message already written. */
export function whatsappLink(message?: string): string {
  const base = `https://wa.me/${business.whatsappNumber}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
