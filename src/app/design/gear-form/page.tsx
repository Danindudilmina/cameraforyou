import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductForm } from "@/components/admin/ProductForm";

export const metadata: Metadata = { title: "Add gear preview", robots: { index: false, follow: false } };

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
        value={{
          name: "", categoryId: "c", brandName: "", summary: "", description: "", mount: "", sensor: "",
          dailyPrice: "", deposit: "", replacementValue: "", discountTiers: null, inBox: "", specs: "", shootTypes: [], searchTerms: "",
          damageInfo: "", worksWith: [], popular: false, published: false,
        }}
      />
    </main>
  );
}
