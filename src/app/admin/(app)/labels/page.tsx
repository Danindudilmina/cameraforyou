import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { one } from "@/lib/cn";
import { getMessages } from "@/i18n";
import { labelMode } from "@/lib/labels/server";
import { sheetGrid } from "@/lib/labels/pdf";
import { LabelPicker } from "@/components/admin/LabelPicker";
import { StatusLabel } from "@/components/ui/StatusLabel";

export const instant = false;
export const metadata: Metadata = { title: "QR labels" };

/** Choose units and print their QR labels (one, or an A4 sheet), with a test label first. */
export default async function LabelsPage({ searchParams }: PageProps<"/admin/labels">) {
  await requireStaff(["owner", "staff"]);
  const t = getMessages().admin.labels;
  const sp = await searchParams;
  const pre = typeof sp.unit === "string" ? sp.unit : null;
  const { data } = await createAdminClient()
    .from("units")
    .select("id, short_code, serial_number, label, is_demo, products (name)")
    .is("archived_at", null)
    .is("lost_at", null)
    .order("short_code");
  const units = (data ?? []).map((u) => ({ id: u.id as string, shortCode: u.short_code as string, name: one(u.products as unknown as { name: string } | null)?.name ?? "", detail: [u.label, u.serial_number].filter(Boolean).join(" · "), demo: Boolean(u.is_demo) }));
  const { final } = labelMode();
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p>{t.intro}</p>
        <StatusLabel tone={final ? "success" : "info"} className="self-start">
          {final ? t.finalMode : t.testMode}
        </StatusLabel>
      </div>
      <LabelPicker units={units} preselected={pre} perSheet={{ standard: sheetGrid("standard").perPage, small: sheetGrid("small").perPage }} />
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
