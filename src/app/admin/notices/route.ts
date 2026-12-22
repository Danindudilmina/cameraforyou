import { getStaffSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { toNotice, type NoticeRow } from "@/lib/notices";

const DAYS = 14;

/** Latest alerts for the bell in the admin header (owner and staff). */
export async function GET() {
  const auth = await getStaffSession();
  if (!auth.ok || auth.session.role === "partner") return new Response("Not allowed", { status: 403 });
  const role = auth.session.role;
  const { data, error } = await createAdminClient()
    .from("message_log")
    .select("id, template, subject, body, created_at, bookings (code, is_demo, customers (full_name))")
    .eq("channel", "email")
    .like("template", "owner\\_%")
    .neq("template", "owner_errors")
    .is("resend_of", null)
    .gte("created_at", new Date(Date.now() - DAYS * 86_400_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) return new Response("Could not load", { status: 500 });
  const notices = (data as NoticeRow[]).map((r) => toNotice(r, role)).filter((n) => n !== null);
  return Response.json({ notices }, { headers: { "Cache-Control": "private, no-store" } });
}
