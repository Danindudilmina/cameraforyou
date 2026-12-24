import { business } from "@/config/business";
import { canViewBooking, itemLines, loadBooking } from "@/lib/booking/service";
import { bookingUrl } from "@/lib/booking/token";

/** Add-to-calendar file (.ics) with the pickup and return times. Opened by number, it leaves the private link out. */
export async function GET(request: Request, ctx: RouteContext<"/booking/[code]/calendar">) {
  const { code } = await ctx.params;
  const k = new URL(request.url).searchParams.get("k");
  const b = await loadBooking(code);
  const who = b ? await canViewBooking(b, k) : null;
  if (!b || !who) return new Response("Not found", { status: 404 });

  const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
  const items = itemLines(b).join(", ");
  const link = who === "number" ? "" : bookingUrl(b.code, b.id);
  const event = (kind: "pickup" | "return", at: string) =>
    [
      "BEGIN:VEVENT",
      `UID:${b.id}-${kind}@cameraforyou.lk`,
      `DTSTAMP:${stamp(new Date().toISOString())}`,
      `DTSTART:${stamp(at)}`,
      `DTEND:${stamp(new Date(new Date(at).getTime() + 30 * 60_000).toISOString())}`,
      `SUMMARY:${esc(`${kind === "pickup" ? "Pick up" : "Return"} camera gear (${b.code})`)}`,
      `LOCATION:${esc(`${business.name}, ${b.location.name}`)}`,
      `DESCRIPTION:${esc([items, link].filter(Boolean).join("\n"))}`,
      "END:VEVENT",
    ].join("\r\n");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Camera For You//Booking//EN", "CALSCALE:GREGORIAN", event("pickup", b.pickupAt), event("return", b.returnAt), "END:VCALENDAR"].join("\r\n");
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${b.code}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
