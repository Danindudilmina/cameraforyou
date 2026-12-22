import type { Metadata } from "next";
import { FileText, Mail, TriangleAlert } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { settingKeys } from "@/lib/settings/definitions";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { ButtonLink } from "@/components/ui/Button";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { SettingsEditor, type SettingRow } from "./SettingsEditor";
import { LaunchChecklist } from "@/components/admin/LaunchChecklist";
import { launchChecks } from "@/lib/launch";
import { getFeatures } from "@/lib/features";
import { noticeHours, type PlaceNotice } from "@/lib/catalogue/place-notice";
import { FeatureSwitches } from "./FeatureSwitches";
import { Halves } from "@/components/admin/Halves";

// Private, per-person admin pages wait for the sign-in check, so they are allowed to block.
export const instant = false;

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const session = await requireStaff(["owner", "staff"]);
  const t = getMessages().admin.settings;
  const supabase = await createClient();
  const { data, error } = await supabase.from("settings").select("key, value, confirmed, updated_at").in("key", settingKeys);

  if (error) {
    return <StatusLabel tone="danger">{error.message}</StatusLabel>;
  }
  const features = await getFeatures();
  // Shared gear: its switch appears once the database update has run, its hours once it is switched on.
  const sharedReady = (data ?? []).some((r) => r.key === "place_notice_hours");
  const rows = ((data ?? []) as SettingRow[]).filter((r) => r.key !== "place_notice_hours" || features.shared_stock);
  // Every active branch gets a line in "Opening hours by branch", new ones starting from the old shop hours.
  const { data: locs } = await supabase.from("locations").select("slug, name").eq("active", true).order("name");
  const places = (locs ?? []).map((l) => ({ slug: l.slug as string, name: l.name as string }));
  const bh = rows.find((r) => r.key === "branch_hours");
  const base = rows.find((r) => r.key === "opening_hours")?.value as { days: number[]; open: string; close: string } | undefined;
  if (bh) {
    const v = { ...((bh.value ?? {}) as Record<string, unknown>) };
    for (const p of places) v[p.slug] ??= { all_day: false, days: base?.days ?? [1, 2, 3, 4, 5, 6, 7], open: base?.open ?? "09:00", close: base?.close ?? "19:00" };
    bh.value = v;
  }
  const travel = rows.find((r) => r.key === "place_notice_hours");
  if (travel) travel.value = Object.fromEntries(places.map((p) => [p.slug, noticeHours((travel.value ?? {}) as PlaceNotice, p.slug)]));
  const confirmedCount = rows.filter((r) => r.confirmed).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
        <p className="text-muted">{t.intro}</p>
        <div className="flex flex-wrap items-center gap-2">
          <StatusLabel tone={confirmedCount === rows.length ? "success" : "info"}>
            {fill(t.confirmedCount, { n: confirmedCount, total: rows.length })}
          </StatusLabel>
        </div>
        {confirmedCount < rows.length && <p className="text-sm">{t.launchBlocked}</p>}
        {session.role !== "owner" && <p className="text-sm text-muted">{t.readOnly}</p>}
        {/* Side by side, wrapping to a second line on a narrow phone. */}
        {session.role === "owner" && (
          <nav aria-label={t.title} className="mt-2 flex flex-wrap gap-2">
            {[
              { href: "/admin/settings/messages", label: getMessages().admin.messagesEditor.link, Icon: Mail },
              { href: "/admin/settings/policies", label: getMessages().admin.policiesEditor.link, Icon: FileText },
              { href: "/admin/settings/errors", label: getMessages().admin.errorsPage.link, Icon: TriangleAlert },
            ].map(({ href, label, Icon }) => (
              <ButtonLink key={href} href={href} variant="secondary">
                <Icon aria-hidden className="size-5" />
                {label}
              </ButtonLink>
            ))}
          </nav>
        )}
      </div>
      <Halves side={session.role === "owner" ? <LaunchChecklist checks={await launchChecks()} /> : null}>
        <FeatureSwitches features={features} hidden={sharedReady ? [] : ["shared_stock"]} canEdit={session.role === "owner"} />
        <SettingsEditor rows={rows} places={places} canEdit={session.role === "owner"} />
      </Halves>
    </div>
  );
}
