import type { Metadata } from "next";
import { getMessages } from "@/i18n";
import { PolicyPage } from "@/components/site/PolicyPage";

const t = getMessages().policies;
export const metadata: Metadata = { title: t.titles.rental_terms, description: t.descriptions.rental_terms, alternates: { canonical: "/terms" } };

export default function TermsPage() {
  return <PolicyPage kind="rental_terms" />;
}
