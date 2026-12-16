import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { settingKeys } from "@/lib/settings/definitions";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { SettingsEditor, type SettingRow } from "./SettingsEditor";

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
  const confirmedCount = rows.filter((r) => r.confirmed).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="text-muted">{t.intro}</p>
        <div className="flex flex-wrap items-center gap-2">
          <StatusLabel tone={confirmedCount === rows.length ? "success" : "info"}>
            {fill(t.confirmedCount, { n: confirmedCount, total: rows.length })}
          </StatusLabel>
        </div>
        {confirmedCount < rows.length && <p className="text-sm">{t.launchBlocked}</p>}
        {session.role !== "owner" && <p className="text-sm text-muted">{t.readOnly}</p>}
      </div>
      <SettingsEditor rows={rows} canEdit={session.role === "owner"} />
    </div>
  );
}
