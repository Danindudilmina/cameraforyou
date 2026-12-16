import { createAdminClient } from "@/lib/supabase/admin";
import { canViewBooking, loadBooking } from "@/lib/booking/service";

/** The signed rental agreement, for the customer (private link or signed in) and staff only. */
export async function GET(request: Request, { params }: RouteContext<"/booking/[code]/agreement">) {
  const { code } = await params;
  const k = new URL(request.url).searchParams.get("k");
  const b = await loadBooking(code.toUpperCase());
  if (!b || !(await canViewBooking(b, k))) return new Response("Not found", { status: 404 });
  const db = createAdminClient();
  const { data: h } = await db.from("handovers").select("agreement_pdf_path").eq("booking_id", b.id).eq("kind", "pickup").maybeSingle();
  if (!h?.agreement_pdf_path) return new Response("Not found", { status: 404 });
  const { data: file } = await db.storage.from("agreements").download(h.agreement_pdf_path);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Camera-For-You-agreement-${b.code}.pdf"`,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
