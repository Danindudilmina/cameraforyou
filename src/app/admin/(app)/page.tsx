import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";

// Phase 1: Settings is the only admin screen so far. "Today" becomes the first screen in Phase 4.
export default async function AdminHome() {
  await requireStaff();
  redirect("/admin/settings");
}
