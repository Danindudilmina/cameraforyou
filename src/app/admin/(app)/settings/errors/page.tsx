import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { BackBar } from "@/components/admin/BackBar";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDayTime } from "@/lib/format";
import { getMessages } from "@/i18n";

export const instant = false;
export const metadata: Metadata = { title: "Errors" };

/** The last 100 errors the website logged (server and browser). */
export default async function ErrorsPage() {
  await requireStaff(["owner"]);
  const t = getMessages().admin.errorsPage;
  const { data } = await createAdminClient().from("error_log").select("id, at, source, message, path, context").order("at", { ascending: false }).limit(100);
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/settings" label={t.back} />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
        <p className="text-muted">{t.intro}</p>
      </div>
      {!data?.length ? (
        <p className="font-medium text-success">{t.none}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {data.map((e) => (
            <li key={e.id} className="flex flex-col gap-1 rounded-card border border-line bg-surface p-3">
              <span className="text-sm text-muted tabular">
                {formatDayTime(new Date(e.at))} · {e.source === "server" ? t.server : t.browser} · {e.path ?? "?"}
              </span>
              <span className="font-mono text-sm break-words">{e.message}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
