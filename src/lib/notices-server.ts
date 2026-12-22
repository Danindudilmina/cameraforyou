import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { toNotice, type Notice, type NoticeRow } from "./notices";

export const NOTICE_DAYS = 14;

/** Latest alerts, newest first. Check the person is signed in as owner or staff before calling. */
export async function loadNotices(role: "owner" | "staff"): Promise<Notice[] | null> {
  const { data, error } = await createAdminClient()
    .from("message_log")
    .select("id, template, subject, body, created_at, bookings (code, is_demo, customers (full_name))")
    .eq("channel", "email")
    .like("template", "owner\\_%")
    .neq("template", "owner_errors")
    .is("resend_of", null)
    .gte("created_at", new Date(Date.now() - NOTICE_DAYS * 86_400_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) return null;
  return (data as NoticeRow[]).map((r) => toNotice(r, role)).filter((n) => n !== null);
}
