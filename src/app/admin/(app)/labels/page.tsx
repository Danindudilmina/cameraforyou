import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { BackBar } from "@/components/admin/BackBar";
import { createAdminClient } from "@/lib/supabase/admin";
import { one } from "@/lib/cn";
import { getMessages } from "@/i18n";
import { labelMode } from "@/lib/labels/server";
import { sheetGrid } from "@/lib/labels/pdf";
import { LabelPicker } from "@/components/admin/LabelPicker";
import { StatusLabel } from "@/components/ui/StatusLabel";

export const instant = false;

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 864e5).toISOString();
}
export const metadata: Metadata = { title: "QR labels" };

/** Choose units and print their QR labels (one, or an A4 sheet), with a test label first. */
export default async function LabelsPage({ searchParams }: PageProps<"/admin/labels">) {
  await requireStaff(["owner", "staff"]);
  const t = getMessages().admin.labels;
  const sp = await searchParams;
  // Units sent from the gear form (?unit= or ?units=a,b) are the new ones; with none, units added in the last 7 days.
  const asked = [sp.unit, sp.units].flatMap((v) => (typeof v === "string" ? v.split(",") : [])).filter((v) => /^[0-9a-f-]{36}$/.test(v));
  const { data } = await createAdminClient()
    .from("units")
    .select("id, short_code, serial_number, label, is_demo, created_at, products (name), locations!units_location_id_fkey (name)")
    .is("archived_at", null)
    .is("lost_at", null)
    .order("created_at", { ascending: false });
  const all = (data ?? []).map((u) => ({
    id: u.id as string,
    shortCode: u.short_code as string,
    name: one(u.products as unknown as { name: string } | null)?.name ?? "",
    detail: [u.label, u.serial_number].filter(Boolean).join(" · "),
    place: one(u.locations as unknown as { name: string } | null)?.name ?? "",
    demo: Boolean(u.is_demo),
    createdAt: u.created_at as string,
  }));
  const weekAgo = daysAgoIso(7);
  const isNew = (u: (typeof all)[number]) => (asked.length ? asked.includes(u.id) : u.createdAt >= weekAgo);
  const byCode = (a: { shortCode: string }, b: { shortCode: string }) => a.shortCode.localeCompare(b.shortCode);
  const fresh = all.filter(isNew).sort(byCode);
  const recent = all.filter((u) => !isNew(u));
  const { final } = labelMode();
  return (
    <div className="flex flex-col gap-4 max-md:pb-16 md:gap-6">
      <BackBar href="/admin/more" label={getMessages().admin.more.title} />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
        <p>{t.intro}</p>
        <StatusLabel tone={final ? "success" : "info"} className="self-start">
          {final ? t.finalMode : t.testMode}
        </StatusLabel>
      </div>
      <LabelPicker fresh={fresh} recent={recent} preselect={asked.length > 0} perSheet={{ standard: sheetGrid("standard").perPage, small: sheetGrid("small").perPage }} />
      <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
        <h2 className="font-semibold">{t.whereTitle}</h2>
        <ul className="ml-5 list-disc">
          {t.where.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
