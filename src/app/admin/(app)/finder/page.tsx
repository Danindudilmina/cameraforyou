import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { BackBar } from "@/components/admin/BackBar";
import { getFeatures } from "@/lib/features";
import { createAdminClient } from "@/lib/supabase/admin";
import { readFinderRules } from "@/lib/finder";
import { getMessages } from "@/i18n";
import { FinderRulesForm } from "@/components/admin/FinderRulesForm";
import { Halves } from "@/components/admin/Halves";

export const instant = false;
export const metadata: Metadata = { title: "Gear finder" };

/** Owner edits the gear finder's rules. Shown only when the Gear finder switch is on. */
export default async function AdminFinderPage() {
  await requireStaff(["owner"]);
  if (!(await getFeatures()).gear_finder) notFound();
  const t = getMessages().admin.finder;
  const db = createAdminClient();
  const [{ data: row }, { data: products }] = await Promise.all([
    db.from("settings").select("value").eq("key", "finder_rules").maybeSingle(),
    db.from("products").select("id, name, shoot_types").eq("published", true).is("archived_at", null).order("name"),
  ]);
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/more" label={getMessages().admin.more.title} />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
        <p className="max-w-[60ch] text-muted">{t.intro}</p>
        <Link href="/finder" target="_blank" className="inline-flex min-h-11 items-center gap-2 self-start font-semibold underline underline-offset-4">
          {t.view}
          <ExternalLink aria-hidden className="size-4" />
        </Link>
      </div>
      <Halves>
        <FinderRulesForm initial={readFinderRules(row?.value)} gear={(products ?? []).map((p) => ({ id: p.id, name: p.name, tagged: p.shoot_types ?? [] }))} />
      </Halves>
    </div>
  );
}
