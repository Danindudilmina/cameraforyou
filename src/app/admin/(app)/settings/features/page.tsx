import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getFeatures } from "@/lib/features";
import { getMessages } from "@/i18n";
import { FeatureSwitches } from "../FeatureSwitches";

export const instant = false;
export const metadata: Metadata = { title: "New features" };

/** Settings → New features: one on/off switch each. The owner changes them; staff can only look. */
export default async function FeaturesPage() {
  const session = await requireStaff(["owner", "staff"]);
  const t = getMessages().admin.settings;
  const canEdit = session.role === "owner";
  return (
    <div className="flex flex-col gap-5">
      <Link href="/admin/settings" className="-ml-2 flex min-h-11 items-center gap-2 self-start rounded-card px-2 font-medium hover:bg-off-white">
        <ArrowLeft aria-hidden className="size-5" />
        {t.title}
      </Link>
      <h1 className="text-3xl font-bold">{t.features.title}</h1>
      <p className="text-muted">{t.features.intro}</p>
      {!canEdit && <p className="text-sm text-muted">{t.readOnly}</p>}
      <FeatureSwitches features={await getFeatures()} canEdit={canEdit} />
    </div>
  );
}
