import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductForm } from "@/components/admin/ProductForm";

export const metadata: Metadata = { title: "Gear form preview", robots: { index: false, follow: false } };

/** Development only: the Add gear form's look (saving needs an owner sign-in, so it won't save here). */
export default function GearFormPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6">
      <ProductForm
        categories={[{ id: "c", name: "Cameras" }]}
        brands={["Sony", "Canon"]}
        otherProducts={[]}
        locations={[
          { id: "m", name: "Moratuwa" },
          { id: "b", name: "Bambalapitiya" },
          { id: "g", name: "Galle" },
        ]}
        images={[{ key: "i1", id: "00000000-0000-0000-0000-000000000001", url: "/brand/icon.svg", alt: "Sony A7 III, front", originalAlt: "Sony A7 III, front" }]}
        units={[
          { key: "a", id: "00000000-0000-0000-0000-00000000000a", serial: "SN12345", label: "A7 III #1", locationId: "m", condition: "good", purchaseDate: "", purchaseCost: "", notes: "", active: true },
          { key: "b", id: "00000000-0000-0000-0000-00000000000b", serial: "SN67890", label: "", locationId: "b", condition: "excellent", purchaseDate: "", purchaseCost: "", notes: "", active: true },
        ]}
        value={{
          id: "00000000-0000-0000-0000-0000000000ff", name: "Sony A7 III", categoryId: "c", brandName: "", summary: "", description: "", mount: "", sensor: "",
          dailyPrice: "", deposit: "", replacementValue: "", discountTiers: null, inBox: "", specs: "", shootTypes: [], searchTerms: "",
          damageInfo: "", worksWith: [], popular: false, published: false,
        }}
      />
    </main>
  );
}
