import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { BackBar } from "@/components/admin/BackBar";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMessages } from "@/i18n";
import { StaffManager, type StaffRow } from "@/components/admin/StaffManager";

export const instant = false;
export const metadata: Metadata = { title: "Staff accounts" };

/** Owner only: who can sign in to the admin. */
export default async function StaffPage() {
  await requireStaff(["owner"]);
  const t = getMessages().admin.staff;
  const db = createAdminClient();
  const { data: profiles } = await db.from("profiles").select("id, role, full_name, created_at").in("role", ["owner", "staff"]).order("created_at");
  const rows: StaffRow[] = [];
  for (const p of profiles ?? []) {
    const { data } = await db.auth.admin.getUserById(p.id);
    const factors = data.user?.factors?.filter((f) => f.status === "verified").length ?? 0;
    rows.push({
      id: p.id,
      name: p.full_name ?? "",
      email: data.user?.email ?? "",
      role: p.role as "owner" | "staff",
      lastSignIn: data.user?.last_sign_in_at ?? null,
      ready: factors > 0,
    });
  }
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/more" label={getMessages().admin.more.title} />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
        <p className="max-w-[65ch] text-muted">{t.intro}</p>
      </div>
      <StaffManager rows={rows} />
    </div>
  );
}
