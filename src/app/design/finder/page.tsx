import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { readFinderRules } from "@/lib/finder";
import { FinderRulesForm } from "@/components/admin/FinderRulesForm";

export const instant = false;
export const metadata: Metadata = { title: "Gear finder preview", robots: { index: false, follow: false } };

/** Development only: the owner's Gear finder screen with current rules, no sign-in (saving needs sign-in). */
export default async function FinderPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  await connection();
  const db = createAdminClient();
  const [{ data: row }, { data: products }] = await Promise.all([
    db.from("settings").select("value").eq("key", "finder_rules").maybeSingle(),
    db.from("products").select("id, name, shoot_types").eq("published", true).is("archived_at", null).order("name"),
  ]);
  const rules = readFinderRules(row?.value);
  if (products?.[0]) rules.types.wedding = { ...rules.types.wedding, tip: "Bring a second battery for long weddings.", picks: [products[0].id] };
  return (
    <div className="mx-auto max-w-3xl p-4">
      <FinderRulesForm initial={rules} gear={(products ?? []).map((p) => ({ id: p.id, name: p.name, tagged: p.shoot_types ?? [] }))} />
    </div>
  );
}
