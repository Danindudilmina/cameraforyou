import { getStaffSession } from "@/lib/auth";
import { loadNotices } from "@/lib/notices-server";

/** Latest alerts for the bell in the admin header (owner and staff). */
export async function GET() {
  const auth = await getStaffSession();
  if (!auth.ok || auth.session.role === "partner") return new Response("Not allowed", { status: 403 });
  const notices = await loadNotices(auth.session.role);
  if (!notices) return new Response("Could not load", { status: 500 });
  return Response.json({ notices }, { headers: { "Cache-Control": "private, no-store" } });
}
