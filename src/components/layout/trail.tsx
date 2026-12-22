"use client";

import { Suspense, useEffect, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/cn";
import { cleanUrl, pathOf, previousOf, step } from "@/lib/trail";
import { useMessages } from "@/i18n/client";

const KEY = "cfy_trail";
const EVENT = "cfy-trail";
/** The page a step back is going to: the browser's back button, or a Back link. */
let backTo: string | null = null;

function read(): string {
  try {
    return sessionStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function parse(raw: string): string[] {
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && /^\/(?!\/)/.test(x)) : [];
  } catch {
    return [];
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

function Recorder() {
  const path = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => {
    const onPop = () => {
      backTo = location.pathname;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    const back = backTo === path;
    backTo = null;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(step(parse(read()), cleanUrl(path, search), back)));
    } catch {
      return; // Private mode: Back uses each page's usual place.
    }
    window.dispatchEvent(new Event(EVENT));
  }, [path, search]);
  return null;
}

/** Put once in a layout: remembers the pages visited in this tab. */
export function TrailRecorder() {
  return (
    <Suspense fallback={null}>
      <Recorder />
    </Suspense>
  );
}

/** How many steps back in the browser's own history the page is, if the browser can tell. */
function stepsBack(url: string): number {
  const nav = (window as { navigation?: { currentEntry: { index: number } | null; entries(): { url: string | null }[] } }).navigation;
  const at = nav?.currentEntry?.index ?? -1;
  const entries = at > 0 ? nav!.entries() : [];
  for (let i = at - 1; i >= 0; i--) {
    const u = entries[i]?.url;
    if (!u) continue;
    const { origin, pathname, search } = new URL(u);
    if (origin === location.origin && cleanUrl(pathname, search) === url) return at - i;
  }
  return 0;
}

function useName() {
  const t = useMessages();
  const a = t.admin;
  const names: Record<string, string> = {
    "/": t.nav.home,
    "/gear": t.nav.gear,
    "/kits": t.nav.kits,
    "/cart": t.nav.booking,
    "/account": t.nav.account,
    "/saved": t.saved.title,
    "/finder": t.finder.navLink,
    "/admin/today": a.today.title,
    "/admin/calendar": a.calendar.title,
    "/admin/scan": a.scan.title,
    "/admin/bookings": a.bookings.back,
    "/admin/notifications": a.notices.title,
    "/admin/more": a.more.title,
    "/admin/gear": a.more.gear,
    "/admin/kits": a.more.kits,
    "/admin/coupons": a.more.coupons,
    "/admin/finder": a.more.finder,
    "/admin/reviews": a.more.reviews,
    "/admin/reports": a.more.reports,
    "/admin/settings": a.more.settings,
    "/admin/labels": a.labels.title,
    "/admin/staff": a.more.staff,
  };
  return (path: string) => names[path] ?? /^\/admin\/bookings\/(CFY-[A-Z0-9]+)$/.exec(path)?.[1] ?? t.common.back;
}

/**
 * "<- Today": goes to the page the person came from and names it. Uses the browser's own step back
 * where it can, so the list is where they left it. Opened from a link or a new tab: `href` and `label`.
 */
export function BackLink({ href, label, className, onlyIfCameFrom = false }: { href: string; label: string; className?: string; onlyIfCameFrom?: boolean }) {
  const path = usePathname();
  const name = useName();
  const raw = useSyncExternalStore(subscribe, read, () => "[]");
  const from = useMemo(() => previousOf(parse(raw), path), [raw, path]);
  if (!from && onlyIfCameFrom) return null;
  const to = from ?? href;
  return (
    <Link
      href={to}
      onClick={(e) => {
        if (!from || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        backTo = pathOf(from);
        const n = stepsBack(from);
        if (!n) return;
        e.preventDefault();
        window.history.go(-n);
      }}
      className={cn("-ml-2 inline-flex min-h-11 items-center gap-2 rounded-card px-2 font-medium", className)}
    >
      <ArrowLeft aria-hidden className="size-5 shrink-0" />
      {pathOf(to) === pathOf(href) ? label : name(pathOf(to))}
    </Link>
  );
}
