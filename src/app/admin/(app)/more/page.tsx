import type { Metadata } from "next";
import Link from "next/link";
import { ThemeRow } from "@/components/ui/ThemeChoice";
import { BarChart3, Boxes, ChevronRight, Compass, Star, KeyRound, TicketPercent, Users, Package, Printer, ScanLine, Settings, Truck, Warehouse } from "lucide-react";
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
  const catalogue = only([
    me.role === "owner" && { href: "/admin/gear", label: t.more.gear, Icon: Package },
    me.role === "owner" && features.kits && { href: "/admin/kits", label: t.more.kits, Icon: Boxes },
    me.role === "owner" && features.coupons && { href: "/admin/coupons", label: t.more.coupons, Icon: TicketPercent },
    me.role === "owner" && features.gear_finder && { href: "/admin/finder", label: t.more.finder, Icon: Compass },
  ]);
  const business = only([
    me.role === "owner" && features.reviews && { href: "/admin/reviews", label: t.more.reviews, Icon: Star },
    me.role === "owner" && features.reports && { href: "/admin/reports", label: t.more.reports, Icon: BarChart3 },
  ]);
  const counter = only([
    me.role !== "partner" && { href: "/admin/scan?mode=prepare", label: t.more.prepare, Icon: ScanLine },
    { href: "/admin/scan?mode=stock", label: t.more.stock, Icon: Warehouse },
    me.role !== "partner" && { href: "/admin/scan?mode=move", label: t.more.move, Icon: Truck },
    me.role !== "partner" && { href: "/admin/labels", label: t.more.labels, Icon: Printer },
  ]);
  const settings = only([
    me.role !== "partner" && { href: "/admin/settings", label: t.more.settings, Icon: Settings },
    me.role === "owner" && { href: "/admin/staff", label: t.more.staff, Icon: Users },
    { href: "/admin/password", label: t.more.password, Icon: KeyRound },
  ]);
  const groups = [
    { title: t.more.groups.counter, links: counter },
    { title: t.more.groups.catalogue, links: catalogue },
    { title: t.more.groups.business, links: business },
    { title: t.more.groups.settings, links: settings },
  ].filter((g) => g.links.length);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold md:text-3xl">{t.more.title}</h1>
      {done && (
        <p role="status" className="rounded-card border border-success/30 bg-surface p-3 font-semibold text-success">
          {t.reset.done}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        {groups.map((g) => (
          <section key={g.title} className="flex flex-col gap-1.5">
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
              {g.links === settings && <ThemeRow />}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
