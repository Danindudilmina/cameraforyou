import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getFeatures } from "@/lib/features";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { colomboDateKey } from "@/lib/format";
import { getMessages } from "@/i18n";
import { CouponForm } from "@/components/admin/CouponForm";
import { BackBar } from "@/components/admin/BackBar";
import { Halves } from "@/components/admin/Halves";

export const instant = false;
export const metadata: Metadata = { title: "Edit coupon" };

export default async function EditCouponPage({ params }: PageProps<"/admin/coupons/[id]">) {
  await requireStaff(["owner"]);
  if (!(await getFeatures()).coupons) notFound();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: c } = await (await createClient()).from("coupons").select("id, code, kind, value, valid_to, max_uses, min_spend, active, can_combine, note").eq("id", id).maybeSingle();
  if (!c) notFound();
  const { count } = await createAdminClient().from("bookings").select("id", { count: "exact", head: true }).eq("coupon_id", id).not("status", "in", "(expired,rejected,cancelled)");
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/coupons" label={getMessages().admin.more.coupons} />
      <h1 className="text-2xl font-bold md:text-3xl">{getMessages().admin.coupons.edit}</h1>
      <Halves>
        <CouponForm
          value={{
            id: c.id,
            code: c.code,
            kind: c.kind as "percent" | "amount",
            value: String(c.value),
            validTo: c.valid_to ? colomboDateKey(new Date(c.valid_to)) : "",
            maxUses: c.max_uses ? String(c.max_uses) : "",
            minSpend: c.min_spend ? String(c.min_spend) : "",
            active: c.active,
            canCombine: c.can_combine,
            note: c.note ?? "",
            used: count ?? 0,
          }}
        />
      </Halves>
    </div>
  );
}
