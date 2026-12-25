import type { Metadata } from "next";
import { getMessages } from "@/i18n";
import { getCatalogue } from "@/lib/catalogue/data";
import { BackLink } from "@/components/layout/trail";
import { SavedList, type SavedItem } from "@/components/site/SavedList";
import { productHref } from "@/components/site/GearGrid";

export const metadata: Metadata = { title: getMessages().saved.title };

export default async function SavedPage() {
  const t = getMessages();
  const { products } = await getCatalogue();
  const items: SavedItem[] = products.map((p) => ({
    id: p.id,
    href: productHref(p),
    name: p.name,
    summary: p.summary,
    dailyPrice: p.dailyPrice,
    image: p.images[0]?.srcSet.split(", ")[0]?.split(" ")[0] ?? null,
  }));
  return (
    <div className="mx-auto flex max-w-content flex-col gap-4 px-4 pt-2 pb-10 sm:px-6 md:gap-6 md:pt-6">
      <BackLink href="/account" label={t.nav.account} className="-mb-2 self-start md:-mb-4 hover:bg-hover" />
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">{t.saved.title}</h1>
        <p className="text-muted">{t.saved.intro}</p>
      </div>
      <SavedList items={items} />
    </div>
  );
}
