import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";

// Private, per-person admin pages wait for the sign-in check, so they are allowed to block.
export const instant = false;

// Today is the first screen for owner and staff.
export default async function AdminHome() {
  const session = await requireStaff();
  redirect(session.role === "partner" ? "/admin/settings" : "/admin/today");
}
