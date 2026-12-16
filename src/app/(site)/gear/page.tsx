import type { Metadata } from "next";
import { getMessages } from "@/i18n";
import { CatalogueView } from "@/components/site/CatalogueView";

export const metadata: Metadata = { title: getMessages().catalogue.allGear };

export default function GearPage({ searchParams }: PageProps<"/gear">) {
  return <CatalogueView category={null} searchParams={searchParams} />;
}
