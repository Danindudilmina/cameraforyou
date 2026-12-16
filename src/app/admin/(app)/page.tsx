import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";

// Private, per-person admin pages wait for the sign-in check, so they are allowed to block.
export const instant = false;

// Bookings first (owner and staff). "Today" becomes the first screen in Phase 4.
export default async function AdminHome() {
  const session = await requireStaff();
  redirect(session.role === "partner" ? "/admin/settings" : "/admin/bookings");
}
