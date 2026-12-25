import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMessages } from "@/i18n";
import { getFeatures } from "@/lib/features";
import { getKits } from "@/lib/catalogue/kits";
import { DateBar } from "@/components/site/DateBar";
import { KitGrid } from "@/components/site/KitParts";
import { GearGridSkeleton } from "@/components/site/GearGrid";

export async function generateMetadata(): Promise<Metadata> {
  const t = getMessages().kits;
  return { title: t.title, description: t.intro };
}

/** Ready-made sets. Hidden (404) until Kits is switched on in Settings. */
export default async function KitsPage() {
  const t = getMessages().kits;
  const [features, kits] = await Promise.all([getFeatures(), getKits()]);
  if (!features.kits || kits.length === 0) notFound();
  return (
    <>
    <DateBar />
    <div className="mx-auto flex max-w-content flex-col gap-6 px-4 pt-4 pb-10 sm:px-6 md:pt-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="max-w-[60ch] text-muted">{t.intro}</p>
      </div>
      <Suspense fallback={<GearGridSkeleton count={3} />}>
        <KitGrid kits={kits} />
      </Suspense>
    </div>
    </>
  );
}
