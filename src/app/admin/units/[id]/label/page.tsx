import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { one } from "@/lib/cn";
import { siteUrl } from "@/lib/booking/token";
import { getMessages } from "@/i18n";
import { Wordmark } from "@/components/brand/Logo";
import { PrintButton } from "./PrintButton";

export const instant = false;
export const metadata: Metadata = { title: "QR label" };

/** Printable label: the QR code opens this unit's admin page (staff sign-in still needed). */
export default async function LabelPage({ params }: PageProps<"/admin/units/[id]/label">) {
  await requireStaff(["owner", "staff"]);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: unit } = await createAdminClient().from("units").select("id, serial_number, label, products (name)").eq("id", id).maybeSingle();
  if (!unit) notFound();
  const u = getMessages().admin.unitPage;
  const svg = await QRCode.toString(`${siteUrl()}/admin/units/${unit.id}`, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });
  return (
    <main className="mx-auto flex max-w-md flex-col items-center gap-6 p-6 print:p-0">
      <p className="text-center text-muted print:hidden">{u.labelHint}</p>
      <div className="flex w-[62mm] flex-col items-center gap-2 border border-ink bg-white p-3 text-ink">
        <Wordmark on="light" title="" className="h-[12px] w-auto" />
        <div className="w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="text-center text-sm leading-tight font-semibold">{one(unit.products)?.name}</p>
        <p className="text-center font-mono text-sm leading-tight">{unit.label ? `${unit.label} · ` : ""}{unit.serial_number}</p>
      </div>
      <PrintButton label={u.print} />
    </main>
  );
}
