import type { Metadata } from "next";
import { getMessages } from "@/i18n";
import { PolicyPage } from "@/components/site/PolicyPage";

const t = getMessages().policies;
export const metadata: Metadata = { title: t.titles.privacy, description: t.descriptions.privacy, alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  return <PolicyPage kind="privacy" />;
}
