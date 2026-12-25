import { Suspense } from "react";
import type { Metadata } from "next";
import { GearGridSkeleton } from "@/components/site/GearGrid";
import { notFound } from "next/navigation";
import { getCatalogue } from "@/lib/catalogue/data";
import { CatalogueView } from "@/components/site/CatalogueView";

export async function generateStaticParams() {
  const { categories } = await getCatalogue();
  return categories.map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/gear/[category]">): Promise<Metadata> {
  const { category } = await params;
  const c = (await getCatalogue()).categories.find((x) => x.slug === category);
  return { title: c?.name ?? "Gear" };
}

export default function CategoryPage({ params, searchParams }: PageProps<"/gear/[category]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-content px-4 pt-4 pb-10 sm:px-6 md:pt-8">
          <GearGridSkeleton count={4} />
        </div>
      }
    >
      <Category params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Category({ params, searchParams }: PageProps<"/gear/[category]">) {
  const { category } = await params;
  const { categories } = await getCatalogue();
  if (!categories.some((c) => c.slug === category)) notFound();
  return <CatalogueView category={category} searchParams={searchParams} />;
}
