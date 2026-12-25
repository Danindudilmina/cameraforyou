import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getFeatures } from "@/lib/features";
import { getMessages } from "@/i18n";
import { KitForm } from "@/components/admin/KitForm";
import { kitProductOptions } from "../options";
import { BackBar } from "@/components/admin/BackBar";
import { Halves } from "@/components/admin/Halves";

export const instant = false;
export const metadata: Metadata = { title: "Add kit" };

export default async function NewKitPage() {
  await requireStaff(["owner"]);
  if (!(await getFeatures()).kits) notFound();
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/kits" label={getMessages().admin.more.kits} />
      <h1 className="text-2xl font-bold md:text-3xl">{getMessages().admin.kits.add}</h1>
      <Halves>
        <KitForm products={await kitProductOptions()} value={{ name: "", description: "", dailyPrice: "", deposit: "", published: false, archived: false, discountTiers: null, items: [] }} />
      </Halves>
    </div>
  );
}
