"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Ban, Bell, CalendarPlus, CircleAlert, Clock, ReceiptText, type LucideIcon } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { formatDayTime } from "@/lib/format";
import { countNew, since, type Notice, type NoticeKind } from "@/lib/notices";

/** The newest alert already looked at, on this device only: staff share one login. */
const SEEN_KEY = "cfy_notices_seen";

/* Every check uses a little of the Netlify allowance: often while admin is being used, less often when it is only left open. */
const BUSY_MS = 60_000;
const IDLE_MS = 180_000;
const IDLE_AFTER_MS = 10 * 60_000;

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
  lost_scanned: { Icon: CircleAlert, urgent: true },
  card_paid: { Icon: ReceiptText },
  card_problem: { Icon: CircleAlert, urgent: true },
};

function readSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}
function saveSeen(at: string) {
  try {
    localStorage.setItem(SEEN_KEY, at);
  } catch {}
}

/** Bell in the admin header: how many alerts are new, and the latest ones. Opening it marks them as seen on this device. */
export function NoticeBell() {
  const t = useMessages().admin.notices;
  const [list, setList] = useState<Notice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);
  /** While the list is open, what was new when it opened stays marked. */
  const [newSince, setNewSince] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const open = useRef(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/admin/notices", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const { notices } = (await res.json()) as { notices: Notice[] };
      const newest = notices[0]?.at ?? new Date().toISOString();
      // First time on this device: start from now, not with two weeks of old alerts. Open: they are being read.
      if (!readSeen() || open.current) saveSeen(newest);
      setSeen(readSeen() ?? newest);
      setNow(Date.now());
      setList(notices);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    let last = 0;
    let used = Date.now();
    const check = () => {
      if (document.hidden) return;
      const t = Date.now();
      if (t - last < (t - used > IDLE_AFTER_MS ? IDLE_MS : BUSY_MS) - 1000) return;
      last = t;
      void load();
    };
    const onUse = () => {
      used = Date.now();
    };
    // Back on this tab: check at once if the last check is over a minute old.
    const onShow = () => {
      onUse();
      check();
    };
    check();
    const timer = setInterval(check, BUSY_MS);
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("pointerdown", onUse);
    window.addEventListener("keydown", onUse);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("pointerdown", onUse);
      window.removeEventListener("keydown", onUse);
    };
  }, [load]);

  const count = countNew(list ?? [], seen);
  const ago = (at: string) => {
    const s = since(at, now);
    if (!s) return formatDayTime(new Date(at));
    return s.unit === "now" ? t.justNow : fill(s.unit === "min" ? t.minAgo : t.hourAgo, { n: s.n });
  };

  return (
    <>
      <button type="button" popoverTarget="cfy-notices" aria-label={count ? fill(t.openNew, { n: count }) : t.title} className="relative flex size-11 shrink-0 items-center justify-center rounded-card text-white hover:bg-white/10">
        <Bell aria-hidden className="size-6" />
        {count > 0 && (
          <span aria-hidden className="absolute top-1 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-magenta px-1 text-[11px] font-bold text-white tabular">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>
      {/* The browser's own popover, like the account menu. No display class here: it would show the closed list. */}
      <div
        id="cfy-notices"
        ref={panel}
        popover="auto"
        role="dialog"
        aria-label={t.title}
        onToggle={(e) => {
          open.current = e.newState === "open";
          if (!open.current) return;
          setNewSince(seen);
          setNow(Date.now());
          if (list?.[0]) {
            saveSeen(list[0].at);
            setSeen(list[0].at);
          }
          if (failed) void load();
        }}
        className="fixed inset-auto top-[calc(60px+env(safe-area-inset-top))] right-[max(8px,calc((100vw-1200px)/2+12px))] m-0 max-h-[min(70dvh,560px)] w-96 max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain rounded-card border border-line bg-surface p-0 text-ink"
      >
        <h2 className="sticky top-0 z-1 border-b border-line bg-surface px-4 py-3 font-semibold">{t.title}</h2>
        {!list ? (
          <p className="p-4 text-muted">{failed ? t.failed : t.loading}</p>
        ) : list.length === 0 ? (
          <p className="p-4 text-muted">{t.none}</p>
        ) : (
          <ul className="divide-y divide-line">
            {list.map((n) => {
              const { Icon, urgent } = LOOK[n.kind];
              const isNew = newSince !== null && Date.parse(n.at) > Date.parse(newSince);
              return (
                <li key={n.id}>
                  <Link href={n.href} onClick={() => panel.current?.hidePopover()} className="flex items-start gap-3 px-4 py-2.5 outline-offset-[-2px] hover:bg-hover">
                    <Icon aria-hidden className={cn("mt-0.5 size-5 shrink-0", urgent ? "text-danger" : "text-muted")} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className={cn("font-semibold", urgent && "text-danger")}>{t.kinds[n.kind]}</span>
                      <span className="flex flex-wrap items-center gap-x-2 text-sm">
                        {n.name && <span className="min-w-0 break-words">{n.name}</span>}
                        {n.code && <span className="tracking-wide whitespace-nowrap text-muted">{n.code}</span>}
                        {n.demo && <span className="rounded bg-off-white px-1.5 text-xs font-semibold text-muted">DEMO</span>}
                      </span>
                      <span className="text-sm text-muted tabular">{ago(n.at)}</span>
                    </span>
                    {isNew && <span className="mt-0.5 shrink-0 rounded bg-magenta px-1.5 text-xs font-semibold text-white">{t.isNew}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
