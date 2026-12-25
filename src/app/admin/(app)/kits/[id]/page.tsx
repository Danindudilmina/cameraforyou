import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getFeatures } from "@/lib/features";
import { createClient } from "@/lib/supabase/server";
import { getMessages } from "@/i18n";
import { KitForm } from "@/components/admin/KitForm";
import { kitProductOptions } from "../options";
import { BackBar } from "@/components/admin/BackBar";
import { Halves } from "@/components/admin/Halves";

export const instant = false;
export const metadata: Metadata = { title: "Edit kit" };

export default async function EditKitPage({ params }: PageProps<"/admin/kits/[id]">) {
  await requireStaff(["owner"]);
  if (!(await getFeatures()).kits) notFound();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = await createClient();
  const { data: kit } = await db.from("kits").select("id, name, description, daily_price, deposit, discount_tiers, published, archived_at, kit_items (product_id, quantity)").eq("id", id).maybeSingle();
  if (!kit) notFound();
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/kits" label={getMessages().admin.more.kits} />
      <h1 className="text-2xl font-bold md:text-3xl break-words">{kit.name}</h1>
      {kit.archived_at && <p className="text-muted">{getMessages().admin.kits.archivedNote}</p>}
      <Halves>
        <KitForm
          products={await kitProductOptions()}
          value={{
            id: kit.id,
            name: kit.name,
            description: kit.description ?? "",
            dailyPrice: String(kit.daily_price),
            deposit: String(kit.deposit),
            published: kit.published,
            archived: Boolean(kit.archived_at),
            discountTiers: (kit.discount_tiers as { min_days: number; percent: number }[] | null) ?? null,
            items: (kit.kit_items ?? []).map((i) => ({ productId: i.product_id, qty: i.quantity })),
          }}
        />
      </Halves>
    </div>
  );
}
