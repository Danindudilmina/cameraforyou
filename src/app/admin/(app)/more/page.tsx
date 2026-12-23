import type { Metadata } from "next";
import Link from "next/link";
import { ThemeRow } from "@/components/ui/ThemeChoice";
import { BarChart3, Boxes, Bug, ChevronRight, Compass, FileText, KeyRound, Mail, Star, TicketPercent, Users, Package, Printer, ScanLine, Settings, Truck, Warehouse } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getMessages } from "@/i18n";
import { getFeatures } from "@/lib/features";

export const instant = false;
export const metadata: Metadata = { title: "More" };

/** Everything that is not in the bottom bar. Only screens this person may open are listed. */
export default async function MorePage({ searchParams }: PageProps<"/admin/more">) {
  const done = (await searchParams).done === "password";
  const me = await requireStaff();
  const t = getMessages().admin;
  const features = await getFeatures();
  type Link_ = { href: string; label: string; Icon: typeof Package };
  const only = (l: (Link_ | false)[]) => l.filter(Boolean) as Link_[];
  const owner = me.role === "owner";
  const notPartner = me.role !== "partner";
  const gear = only([
    owner && { href: "/admin/gear", label: t.more.gear, Icon: Package },
    owner && features.kits && { href: "/admin/kits", label: t.more.kits, Icon: Boxes },
    notPartner && { href: "/admin/labels", label: t.more.labels, Icon: Printer },
    { href: "/admin/scan?mode=stock", label: t.more.stock, Icon: Warehouse },
    notPartner && { href: "/admin/scan?mode=move", label: t.more.move, Icon: Truck },
    notPartner && { href: "/admin/scan?mode=prepare", label: t.more.prepare, Icon: ScanLine },
  ]);
  const offers = only([
    owner && features.coupons && { href: "/admin/coupons", label: t.more.coupons, Icon: TicketPercent },
    owner && features.reviews && { href: "/admin/reviews", label: t.more.reviews, Icon: Star },
    owner && features.gear_finder && { href: "/admin/finder", label: t.more.finder, Icon: Compass },
    owner && { href: "/admin/settings/messages", label: t.more.messages, Icon: Mail },
  ]);
  const business = only([
    owner && features.reports && { href: "/admin/reports", label: t.more.reports, Icon: BarChart3 },
    owner && { href: "/admin/settings/policies", label: t.more.policies, Icon: FileText },
  ]);
  const shop = only([
    notPartner && { href: "/admin/settings", label: t.more.settings, Icon: Settings },
    owner && { href: "/admin/staff", label: t.more.staff, Icon: Users },
    owner && { href: "/admin/settings/errors", label: t.more.errors, Icon: Bug },
  ]);
  const account = only([{ href: "/admin/password", label: t.more.password, Icon: KeyRound }]);
  const groups = [
    { title: t.more.groups.gear, links: gear },
    { title: t.more.groups.offers, links: offers },
    { title: t.more.groups.business, links: business },
    { title: t.more.groups.shop, links: shop },
    { title: t.more.groups.account, links: account },
  ].filter((g) => g.links.length);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold md:text-3xl">{t.more.title}</h1>
      {done && (
        <p role="status" className="rounded-card border border-success/30 bg-surface p-3 font-semibold text-success">
          {t.reset.done}
        </p>
      )}
      {/* Two columns that fill up one after the other, so a short group leaves no gap beside a long one. */}
      <div className="md:columns-2 md:gap-4">
        {groups.map((g) => (
          <section key={g.title} className="mb-4 flex break-inside-avoid flex-col gap-1.5">
            <h2 className="text-sm font-semibold text-muted [font-stretch:100%]">{g.title}</h2>
            <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
              {g.links.map(({ href, label, Icon }) => (
                <li key={href}>
                  <Link href={href} className="flex min-h-12 items-center gap-3 px-4 font-semibold outline-offset-[-2px] hover:bg-hover">
                    <Icon aria-hidden className="size-5 text-muted" />
                    <span className="flex-1">{label}</span>
                    <ChevronRight aria-hidden className="size-5 text-muted" />
                  </Link>
                </li>
              ))}
              {g.links === account && <ThemeRow />}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
