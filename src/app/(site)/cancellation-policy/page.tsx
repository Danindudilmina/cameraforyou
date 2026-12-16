import type { Metadata } from "next";
import { getMessages } from "@/i18n";
import { PolicyPage } from "@/components/site/PolicyPage";

const t = getMessages().policies;
export const metadata: Metadata = { title: t.titles.cancellation, description: t.descriptions.cancellation, alternates: { canonical: "/cancellation-policy" } };

export default function CancellationPage() {
  return <PolicyPage kind="cancellation" />;
}
