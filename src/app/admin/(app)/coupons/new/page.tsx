import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getFeatures } from "@/lib/features";
import { getMessages } from "@/i18n";
import { CouponForm } from "@/components/admin/CouponForm";
import { BackBar } from "@/components/admin/BackBar";
import { Halves } from "@/components/admin/Halves";

export const instant = false;
export const metadata: Metadata = { title: "Add coupon" };

export default async function NewCouponPage() {
  await requireStaff(["owner"]);
  if (!(await getFeatures()).coupons) notFound();
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/coupons" label={getMessages().admin.more.coupons} />
      <h1 className="text-2xl font-bold md:text-3xl">{getMessages().admin.coupons.add}</h1>
      <Halves>
        <CouponForm value={{ code: "", kind: "percent", value: "", validTo: "", maxUses: "", minSpend: "", active: true, canCombine: false, note: "", used: 0 }} />
      </Halves>
    </div>
  );
}
