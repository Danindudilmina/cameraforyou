"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Ban, CalendarPlus, ChevronRight, CircleAlert, Clock, ReceiptText, type LucideIcon } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { addDays } from "@/lib/dates";
import { colomboDateKey, formatDay, formatTime } from "@/lib/format";
import { since, type Notice, type NoticeKind } from "@/lib/notices";
import { LOADED_EVENT, readSeen, saveSeen } from "@/lib/notices-seen";

const LOOK: Record<NoticeKind, { Icon: LucideIcon; urgent?: boolean }> = {
  new_request: { Icon: CalendarPlus },
  new_booking: { Icon: CalendarPlus },
  new_booking_pay_later: { Icon: CalendarPlus },
  slip_uploaded: { Icon: ReceiptText },
  slip_to_check: { Icon: CircleAlert, urgent: true },
  cancelled: { Icon: Ban },
  extension_request: { Icon: Clock },
  overdue: { Icon: CircleAlert, urgent: true },
  next_affected: { Icon: CircleAlert, urgent: true },
  lost_booked: { Icon: CircleAlert, urgent: true },
  lost_scanned: { Icon: CircleAlert, urgent: true },
  card_paid: { Icon: ReceiptText },
  card_problem: { Icon: CircleAlert, urgent: true },
};

/** Notifications grouped by day. Looking at them marks them as seen on this device; what was new stays marked until you leave. */
export function NoticeList({ notices, loadedAt }: { notices: Notice[]; loadedAt: number }) {
  const t = useMessages().admin.notices;
  /** A newer list fetched by the bell while this page is open. */
  const [live, setLive] = useState<{ list: Notice[]; at: number } | null>(null);
  const [newSince, setNewSince] = useState<string | null>(null);
  const visit = useRef<{ seen: string | null; left: number } | null>(null);
  const { list, at: now } = live && live.at > loadedAt ? live : { list: notices, at: loadedAt };
  const newest = list[0]?.at;

  useEffect(() => {
    // Next.js keeps this page in memory after you leave it: coming back is a new visit.
    // (React's development double run leaves and returns at once, which is the same visit.)
    if (!visit.current || (visit.current.left && Date.now() - visit.current.left > 500)) visit.current = { seen: readSeen(), left: 0 };
    visit.current.left = 0;
    // What was seen before this visit is known only in this browser.
    setNewSince(visit.current.seen);
    const onLoaded = (e: Event) => setLive({ list: (e as CustomEvent<Notice[]>).detail, at: Date.now() });
    window.addEventListener(LOADED_EVENT, onLoaded);
    return () => {
      window.removeEventListener(LOADED_EVENT, onLoaded);
      if (visit.current) visit.current.left = Date.now();
    };
  }, []);

  useEffect(() => {
    if (newest) saveSeen(newest);
  }, [newest, live]);

  if (!list.length) return <p className="text-muted">{t.none}</p>;

  const today = colomboDateKey(new Date(now));
  const days = new Map<string, Notice[]>();
  for (const n of list) {
    const key = colomboDateKey(new Date(n.at));
    days.set(key, [...(days.get(key) ?? []), n]);
  }
  const dayTitle = (key: string, first: Notice) => (key === today ? t.today : key === addDays(today, -1) ? t.yesterday : formatDay(new Date(first.at)));
  const when = (n: Notice) => {
    const s = since(n.at, now);
    if (!s || s.unit === "hour") return formatTime(new Date(n.at));
    return s.unit === "now" ? t.justNow : fill(t.minAgo, { n: s.n });
  };

  return [...days].map(([key, items]) => (
    <section key={key} className="flex flex-col gap-2">
      <h2 className="text-xl font-bold">{dayTitle(key, items[0])}</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
        {items.map((n) => {
          const { Icon, urgent } = LOOK[n.kind];
          const isNew = newSince !== null && Date.parse(n.at) > Date.parse(newSince);
          return (
            <li key={n.id}>
              <Link href={n.href} className="flex min-h-14 items-center gap-3 px-3 py-2 outline-offset-[-2px] hover:bg-hover sm:px-4">
                <Icon aria-hidden className={cn("size-5 shrink-0", urgent ? "text-danger" : "text-muted")} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-x-2">
                    <span className={cn("font-semibold", urgent && "text-danger")}>{t.kinds[n.kind]}</span>
                    {isNew && <span className="rounded bg-magenta px-1.5 text-xs font-semibold text-white">{t.isNew}</span>}
                  </span>
                  {/* Phones: name, then code and time. Wider: one line, with the time on the right. */}
                  <span className="flex flex-col gap-x-2 gap-y-0.5 text-sm sm:flex-row sm:flex-wrap sm:items-center">
                    {n.name && <span className="min-w-0 break-words">{n.name}</span>}
                    <span className="flex flex-wrap items-center gap-x-2 text-muted">
                      {n.code && <span className="tracking-wide whitespace-nowrap">{n.code}</span>}
                      {n.demo && <span className="rounded bg-off-white px-1.5 text-xs font-semibold">DEMO</span>}
                      <span className="whitespace-nowrap tabular sm:hidden">{when(n)}</span>
                    </span>
                  </span>
                </span>
                <span className="hidden shrink-0 text-sm text-muted tabular sm:block">{when(n)}</span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  ));
}
