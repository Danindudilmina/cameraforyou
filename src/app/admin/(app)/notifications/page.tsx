import type { Metadata } from "next";
import { BackBar } from "@/components/admin/BackBar";
import { NoticeList } from "@/components/admin/NoticeList";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { requireStaff } from "@/lib/auth";
import { loadNotices, NOTICE_DAYS } from "@/lib/notices-server";

export const instant = false;
export const metadata: Metadata = { title: "Notifications" };

/** Opened from the bell in the admin header. */
export default async function NotificationsPage() {
  const me = await requireStaff(["owner", "staff"]);
  const t = getMessages().admin.notices;
  const notices = await loadNotices(me.role === "owner" ? "owner" : "staff");
  const now = new Date();
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/today" label={getMessages().admin.today.title} />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
        <p className="text-sm text-muted">{fill(t.intro, { n: NOTICE_DAYS })}</p>
      </div>
      {notices ? <NoticeList notices={notices} loadedAt={now.getTime()} /> : <StatusLabel tone="danger">{t.failed}</StatusLabel>}
    </div>
  );
}
