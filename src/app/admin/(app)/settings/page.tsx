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
import { FeatureSwitches } from "./FeatureSwitches";
import { BackBar } from "@/components/admin/BackBar";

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
  const rows = (data ?? []) as SettingRow[];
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
  const confirmedCount = rows.filter((r) => r.confirmed).length;

  const owner = session.role === "owner";
  const features = await getFeatures();

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/more" label={getMessages().admin.more.title} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
        <StatusLabel tone={confirmedCount === rows.length ? "success" : "info"}>{fill(t.confirmedCount, { n: confirmedCount, total: rows.length })}</StatusLabel>
      </div>
      <SettingsEditor
        rows={rows}
        places={places}
        canEdit={owner}
        deposits={features.deposits}
        features={<FeatureSwitches features={features} canEdit={owner} />}
        launch={owner ? <LaunchChecklist checks={await launchChecks()} /> : null}
      />
      <div className="flex flex-col gap-2 text-sm">
        <p className="text-muted">{t.intro}</p>
        {confirmedCount < rows.length && <p>{t.launchBlocked}</p>}
        {!owner && <p className="text-muted">{t.readOnly}</p>}
      </div>
      {/* Side by side, wrapping to a second line on a narrow phone. The same pages are listed in More. */}
      {owner && (
        <nav aria-label={t.also} className="flex flex-wrap gap-2">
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
  );
}
