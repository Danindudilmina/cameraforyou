"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { countNew, type Notice } from "@/lib/notices";
import { readSeen, saveSeen, SEEN_EVENT, sendLoaded } from "@/lib/notices-seen";

/* Every check uses a little of the Netlify allowance: often while admin is being used, less often when it is only left open. */
const BUSY_MS = 60_000;
const IDLE_MS = 180_000;
const IDLE_AFTER_MS = 10 * 60_000;

/** Bell in the admin header: how many alerts are new on this device. Opens the Notifications page. */
export function NoticeBell() {
  const t = useMessages().admin.notices;
  const here = usePathname() === "/admin/notifications";
  const [list, setList] = useState<Notice[]>([]);
  const [seen, setSeen] = useState<string | null>(null);

  useEffect(() => {
    let last = 0;
    let used = Date.now();
    const load = async () => {
      try {
        const res = await fetch("/admin/notices", { cache: "no-store" });
        if (!res.ok) return;
        const { notices } = (await res.json()) as { notices: Notice[] };
        // First time on this device: start from now, not with two weeks of old alerts.
        if (!readSeen()) saveSeen(notices[0]?.at ?? new Date().toISOString());
        setSeen(readSeen());
        setList(notices);
        sendLoaded(notices);
      } catch {
        // Offline for a moment: the next check tries again.
      }
    };
    const check = () => {
      if (document.hidden) return;
      const now = Date.now();
      if (now - last < (now - used > IDLE_AFTER_MS ? IDLE_MS : BUSY_MS) - 1000) return;
      last = now;
      void load();
    };
    const onUse = () => {
      used = Date.now();
    };
    // Back on this tab: check at once if the last check is about a minute old.
    const onShow = () => {
      onUse();
      check();
    };
    const onSeen = (e: Event) => setSeen((e as CustomEvent<string>).detail);
    check();
    const timer = setInterval(check, BUSY_MS);
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("pointerdown", onUse);
    window.addEventListener("keydown", onUse);
    window.addEventListener(SEEN_EVENT, onSeen);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("pointerdown", onUse);
      window.removeEventListener("keydown", onUse);
      window.removeEventListener(SEEN_EVENT, onSeen);
    };
  }, []);

  const count = countNew(list, seen);
  return (
    <Link
      href="/admin/notifications"
      aria-label={count ? fill(t.openNew, { n: count }) : t.title}
      aria-current={here ? "page" : undefined}
      className={cn("relative flex size-11 shrink-0 items-center justify-center rounded-card text-white hover:bg-white/10", here && "bg-white/15")}
    >
      <Bell aria-hidden className="size-6" />
      {count > 0 && (
        <span aria-hidden className="absolute top-1 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-magenta px-1 text-[11px] font-bold text-white tabular">
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
}
