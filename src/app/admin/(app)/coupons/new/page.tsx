import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getFeatures } from "@/lib/features";
import { getMessages } from "@/i18n";
import { CouponForm } from "@/components/admin/CouponForm";

export const instant = false;
export const metadata: Metadata = { title: "Add coupon" };

export default async function NewCouponPage() {
  await requireStaff(["owner"]);
  if (!(await getFeatures()).coupons) notFound();
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{getMessages().admin.coupons.add}</h1>
      <CouponForm value={{ code: "", kind: "percent", value: "", validTo: "", maxUses: "", minSpend: "", active: true, canCombine: false, note: "", used: 0 }} />
    </div>
  );
}
