import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getMessages } from "@/i18n";
import { ProductForm } from "@/components/admin/ProductForm";
import { gearFormOptions } from "../options";
import { Halves } from "@/components/admin/Halves";

export const instant = false;
export const metadata: Metadata = { title: "Add gear" };

export default async function NewGearPage() {
  await requireStaff(["owner"]);
  const t = getMessages().admin.gear;
  const o = await gearFormOptions();
  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin/gear" className="-ml-2 flex min-h-11 items-center gap-2 self-start rounded-card px-2 font-medium hover:bg-off-white">
        <ArrowLeft aria-hidden className="size-5" />
        {t.backToList}
      </Link>
      <h1 className="text-3xl font-bold">{t.newTitle}</h1>
      <Halves>
        <ProductForm
          categories={o.categories}
          brands={o.brands}
          otherProducts={o.otherProducts}
          locations={o.locations}
          value={{
            name: "", categoryId: o.categories[0]?.id ?? "", brandName: "", summary: "", description: "", mount: "", sensor: "",
            dailyPrice: "", deposit: "", replacementValue: "", discountTiers: null, inBox: "", specs: "", shootTypes: [], searchTerms: "",
            damageInfo: "", worksWith: [], popular: false, published: false,
          }}
        />
      </Halves>
    </div>
  );
}
