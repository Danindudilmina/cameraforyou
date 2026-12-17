import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Phone } from "lucide-react";
import { getStaffSession } from "@/lib/auth";
import { business, whatsappLink } from "@/config/business";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { WhatsAppIcon } from "@/components/layout/icons";

export const instant = false;
export const metadata: Metadata = { title: { absolute: "Camera For You" }, robots: { index: false, follow: false } };

/**
 * What a QR label opens (docs/addon-qr-whatsapp.md, Part A). Signed-in staff go to the Scan
 * screen with this item. Anyone else sees only who owns it and how to reach us: no customer,
 * booking, price or availability details, and not even whether the code is real.
 */
export default async function LabelPage({ params }: PageProps<"/q/[code]">) {
  const { code } = await params;
  const staff = await getStaffSession();
  if (staff.ok && /^[A-Za-z0-9]{10}$/.test(code)) redirect(`/admin/scan?code=${code.toUpperCase()}`);
  const t = getMessages().foundItem;
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-12">
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <p className="text-lg">{t.text}</p>
      <a href={whatsappLink(t.message)} className="flex min-h-13 items-center justify-center gap-2 rounded-card bg-magenta px-4 font-semibold text-white hover:bg-magenta-dark">
        <WhatsAppIcon className="size-5" />
        {t.whatsapp}
      </a>
      <a href={`tel:${business.phoneE164}`} className="flex min-h-13 items-center justify-center gap-2 rounded-card border border-ink px-4 font-semibold text-ink hover:bg-off-white">
        <Phone aria-hidden className="size-5" />
        {fill(t.call, { phone: business.phoneDisplay })}
      </a>
    </div>
  );
}
