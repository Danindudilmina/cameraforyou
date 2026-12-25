import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { BackBar } from "@/components/admin/BackBar";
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
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/gear" label={t.backToList} />
      <h1 className="text-2xl font-bold md:text-3xl">{t.newTitle}</h1>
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
