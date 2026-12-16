import { loadBooking, canViewBooking, paidAdvance } from "@/lib/booking/service";
import { getBookingSettings } from "@/lib/booking/quote";
import { bookingToken, siteUrl } from "@/lib/booking/token";
import { amountText, checkoutHash, checkoutUrl, payhereConfig } from "@/lib/payments/payhere";
import { business } from "@/config/business";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { formatRs } from "@/lib/format";

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
// PayHere rejects script tags, emoji and odd characters in fields.
const plain = (s: string, max: number) => s.replace(/[^\p{L}\p{N} .,'@+\-()/]/gu, "").trim().slice(0, max);

/**
 * A full-page hand-over to PayHere (no pop-ups, so it works inside Instagram and Facebook).
 * The hash is made here on the server; the secret never reaches the browser.
 */
export async function GET(request: Request, ctx: RouteContext<"/booking/[code]/pay">) {
  const { code } = await ctx.params;
  const k = new URL(request.url).searchParams.get("k");
  const back = `/booking/${encodeURIComponent(code.toUpperCase())}${k ? `?k=${encodeURIComponent(k)}` : ""}`;
  const b = await loadBooking(code.toUpperCase());
  const c = payhereConfig();
  const settings = await getBookingSettings();
  if (!b || !(await canViewBooking(b, k)) || !c || !settings.payhereEnabled || b.status !== "awaiting_payment") {
    return Response.redirect(new URL(back, request.url), 303);
  }
  const amount = b.advance - paidAdvance(b);
  if (amount <= 0) return Response.redirect(new URL(back, request.url), 303);

  const t = getMessages().booking.card;
  const [first, ...rest] = plain(b.customer.fullName, 60).split(/\s+/);
  const phone = b.customer.phone.replace(/^\+94/, "0").replace(/\D/g, "");
  const base = siteUrl();
  const fields: Record<string, string> = {
    merchant_id: c.merchantId,
    return_url: `${base}/booking/${b.code}?k=${bookingToken(b.id)}&card=1`,
    cancel_url: `${base}/booking/${b.code}?k=${bookingToken(b.id)}`,
    notify_url: `${base}/api/payhere/notify`,
    first_name: first || "Customer",
    last_name: rest.join(" ") || "-",
    email: b.customer.email ?? business.email,
    phone,
    address: business.area.split(",")[0],
    city: business.area.split(",")[0],
    country: "Sri Lanka",
    order_id: b.code,
    items: `Camera For You advance ${b.code}`,
    currency: "LKR",
    amount: amountText(amount),
    hash: checkoutHash(c, b.code, amount),
  };
  const inputs = Object.entries(fields)
    .map(([name, value]) => `<input type="hidden" name="${name}" value="${esc(value)}">`)
    .join("");
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="origin"><meta name="robots" content="noindex">
<title>${esc(t.goingTitle)}</title>
<style>body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#FAF8F9;color:#141414;display:flex;min-height:100dvh;align-items:center;justify-content:center;padding:16px}
main{max-width:420px;width:100%;display:flex;flex-direction:column;gap:16px}h1{font-size:24px;margin:0}
button{min-height:52px;width:100%;border:0;border-radius:8px;background:#BF3C7E;color:#fff;font:600 16px system-ui,sans-serif}
a{color:#141414;min-height:44px;display:inline-flex;align-items:center}</style></head>
<body><main><h1>${esc(t.goingTitle)}</h1><p>${esc(fill(t.goingText, { amount: formatRs(amount) }))}</p>
<form id="f" method="post" action="${checkoutUrl(c)}">${inputs}<button type="submit">${esc(t.continue)}</button></form>
<a href="${esc(back)}">${esc(t.back)}</a></main>
<script>document.getElementById("f").submit()</script></body></html>`;
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "origin", "X-Robots-Tag": "noindex" },
  });
}
