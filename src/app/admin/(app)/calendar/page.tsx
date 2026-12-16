import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Wrench } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn, one } from "@/lib/cn";
import { colomboDateKey, colomboDateTime, formatDayTime, formatTime } from "@/lib/format";
import { addDays, shortDayLabel, longDayLabel } from "@/lib/dates";
import { getMessages } from "@/i18n";
import { parseRange } from "@/lib/booking/range";
import { BlockForm, EndBlockButton } from "@/components/admin/BlockForm";

export const instant = false;
export const metadata: Metadata = { title: "Calendar" };

const DAYS = 14;
const DAY_MS = 86_400_000;

type Kind = "rental" | "hold" | "maintenance" | "block" | "overdue";
type Bar = { id: string; unitId: string; kind: Kind; from: Date; to: Date; label: string; href: string | null; reason: string | null; blockId: string | null };

const barStyle: Record<Kind, string> = {
  rental: "bg-ink text-surface",
  hold: "border border-dashed border-ink bg-surface text-ink",
  maintenance: "border border-info/40 bg-info-tint text-info",
  block: "border border-line bg-off-white text-muted",
  overdue: "border border-danger bg-danger-tint text-danger",
};

const isKey = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

export default async function CalendarPage({ searchParams }: PageProps<"/admin/calendar">) {
  await requireStaff(["owner", "staff"]);
  const t = getMessages().admin;
  const c = t.calendar;
  const sp = await searchParams;
  const now = new Date();
  const todayKey = colomboDateKey(now);
  const fromKey = isKey(sp.from) ? sp.from : todayKey;
  const dayKey = isKey(sp.day) ? sp.day : todayKey;
  const start = colomboDateTime(fromKey, 0);
  const end = colomboDateTime(addDays(fromKey, DAYS), 0);
  const dayStart = colomboDateTime(dayKey, 0);
  const dayEnd = colomboDateTime(addDays(dayKey, 1), 0);
  const winStart = new Date(Math.min(start.getTime(), dayStart.getTime()));
  const winEnd = new Date(Math.max(end.getTime(), dayEnd.getTime()));

  const db = createAdminClient();
  const [{ data: units }, { data: res }] = await Promise.all([
    db.from("units").select("id, serial_number, label, condition, products (name)").eq("active", true).is("archived_at", null).order("created_at"),
    db
      .from("unit_reservations")
      .select("id, unit_id, kind, period, reason, bookings (code, status, return_at, customers (full_name))")
      .eq("active", true)
      .overlaps("period", `[${winStart.toISOString()},${winEnd.toISOString()})`),
  ]);

  const unitRows = (units ?? [])
    .map((u) => ({ id: u.id, name: one(u.products)?.name ?? "", serial: u.serial_number, label: u.label }))
    .sort((x, y) => x.name.localeCompare(y.name) || x.serial.localeCompare(y.serial));

  const bars: Bar[] = (res ?? []).map((r) => {
    const range = parseRange(r.period as string);
    const b = one(r.bookings);
    const overdue = b?.status === "picked_up" && new Date(b.return_at) < now;
    const kind: Kind = overdue ? "overdue" : (r.kind as Kind);
    return {
      id: r.id,
      unitId: r.unit_id,
      kind,
      from: range?.from ?? new Date(0),
      to: range?.to ?? new Date(0),
      label: b ? `${one(b.customers)?.full_name ?? ""} ${b.code}` : (r.reason ?? c.kinds[r.kind]),
      href: b ? `/admin/bookings/${b.code}` : null,
      reason: r.reason,
      blockId: b ? null : r.id,
    };
  });

  const days = Array.from({ length: DAYS }, (_, i) => addDays(fromKey, i));
  const col = (d: Date) => Math.max(0, Math.min(DAYS, (d.getTime() - start.getTime()) / DAY_MS));
  const link = (from: string, day: string) => `/admin/calendar?from=${from}&day=${day}`;

  const dayBars = bars.filter((b) => b.from < dayEnd && b.to > dayStart);
  const blocks = bars.filter((b) => b.blockId && b.to > now).sort((x, y) => x.from.getTime() - y.from.getTime());
  const unitName = (id: string) => {
    const u = unitRows.find((x) => x.id === id);
    return u ? `${u.name} · ${u.label ?? u.serial}` : "";
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{c.title}</h1>
        <BlockForm units={unitRows.map((u) => ({ id: u.id, label: `${u.name} · ${u.label ?? u.serial}` }))} today={todayKey} />
      </div>

      <ul aria-label={c.legend} className="flex flex-wrap gap-2 text-sm">
        {(Object.keys(barStyle) as Kind[]).map((k) => (
          <li key={k} className={cn("rounded px-2 py-0.5 font-semibold", barStyle[k])}>
            {c.kinds[k]}
          </li>
        ))}
      </ul>

      {unitRows.length === 0 && <p className="text-muted">{c.noUnits}</p>}

      {/* Phones: one day as a list. */}
      <section className="flex flex-col gap-3 md:hidden">
        <div className="flex items-center justify-between gap-2">
          <Link href={link(fromKey, addDays(dayKey, -1))} aria-label={c.prevDay} className="flex size-11 items-center justify-center rounded-card border border-line">
            <ChevronLeft aria-hidden className="size-5" />
          </Link>
          <div className="flex flex-col items-center">
            <span className="font-semibold">{longDayLabel(dayKey)}</span>
            {dayKey !== todayKey && (
              <Link href={link(todayKey, todayKey)} className="text-sm underline underline-offset-4">
                {c.today}
              </Link>
            )}
          </div>
          <Link href={link(fromKey, addDays(dayKey, 1))} aria-label={c.nextDay} className="flex size-11 items-center justify-center rounded-card border border-line">
            <ChevronRight aria-hidden className="size-5" />
          </Link>
        </div>
        <ul className="flex flex-col gap-2">
          {unitRows.map((u) => {
            const mine = dayBars.filter((b) => b.unitId === u.id);
            return (
              <li key={u.id} className="flex flex-col gap-1 rounded-card border border-line bg-surface p-3">
                <span className="font-semibold">
                  {u.name} <span className="font-normal text-muted">{u.label ?? u.serial}</span>
                </span>
                {mine.length === 0 ? (
                  <span className="text-sm text-success">{c.freeAllDay}</span>
                ) : (
                  mine.map((b) => {
                    const body = (
                      <>
                        <span className="font-semibold">{c.kinds[b.kind]}</span>
                        <span className="min-w-0 truncate">{b.label}</span>
                        <span className="ml-auto shrink-0 tabular">
                          {b.from > dayStart ? formatTime(b.from, "compact") : "…"}–{b.to < dayEnd ? formatTime(b.to, "compact") : "…"}
                        </span>
                      </>
                    );
                    return b.href ? (
                      <Link key={b.id} href={b.href} className={cn("flex min-h-11 items-center gap-2 rounded px-2 text-sm", barStyle[b.kind])}>
                        {body}
                      </Link>
                    ) : (
                      <div key={b.id} className={cn("flex min-h-11 items-center gap-2 rounded px-2 text-sm", barStyle[b.kind])}>
                        {body}
                      </div>
                    );
                  })
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Tablets and computers: units down the side, days across the top. */}
      <section className="hidden flex-col gap-3 md:flex">
        <div className="flex items-center gap-2">
          <Link href={link(addDays(fromKey, -7), dayKey)} className="flex min-h-11 items-center gap-1 rounded-card border border-line px-3 font-medium">
            <ChevronLeft aria-hidden className="size-5" />
            {c.earlier}
          </Link>
          <Link href={link(todayKey, todayKey)} className="flex min-h-11 items-center rounded-card border border-line px-3 font-medium">
            {c.today}
          </Link>
          <Link href={link(addDays(fromKey, 7), dayKey)} className="flex min-h-11 items-center gap-1 rounded-card border border-line px-3 font-medium">
            {c.later}
            <ChevronRight aria-hidden className="size-5" />
          </Link>
        </div>
        <div className="overflow-hidden rounded-card border border-line bg-surface">
          <div className="grid grid-cols-[180px_1fr] border-b border-line text-sm">
            <div className="p-2 font-semibold">{c.unit}</div>
            <div className="grid" style={{ gridTemplateColumns: `repeat(${DAYS}, minmax(0, 1fr))` }}>
              {days.map((d) => (
                <div key={d} className={cn("border-l border-line p-1 text-center text-xs", d === todayKey && "bg-magenta-tint font-semibold")}>
                  {shortDayLabel(d)}
                </div>
              ))}
            </div>
          </div>
          {unitRows.map((u) => (
            <div key={u.id} className="grid grid-cols-[180px_1fr] border-b border-line last:border-b-0">
              <div className="flex flex-col justify-center p-2 text-sm">
                <span className="truncate font-semibold">{u.name}</span>
                <span className="truncate text-muted">{u.label ?? u.serial}</span>
              </div>
              <div className="relative min-h-14">
                <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${DAYS}, minmax(0, 1fr))` }}>
                  {days.map((d) => (
                    <div key={d} className={cn("border-l border-line", d === todayKey && "bg-magenta-tint/60")} />
                  ))}
                </div>
                {bars
                  .filter((b) => b.unitId === u.id && b.to > start && b.from < end)
                  .map((b) => {
                    const left = (col(b.from) / DAYS) * 100;
                    const width = Math.max(((col(b.to) - col(b.from)) / DAYS) * 100, 2);
                    const cls = cn("absolute top-2 bottom-2 flex items-center gap-1 overflow-hidden rounded px-1.5 text-xs font-semibold whitespace-nowrap", barStyle[b.kind]);
                    const title = `${c.kinds[b.kind]}: ${b.label} (${formatDayTime(b.from)} – ${formatDayTime(b.to)})`;
                    const body = (
                      <>
                        {b.kind === "maintenance" && <Wrench aria-hidden className="size-3.5 shrink-0" />}
                        <span className="truncate">
                          {b.kind === "overdue" ? `${c.kinds.overdue}: ` : ""}
                          {b.label}
                        </span>
                      </>
                    );
                    return b.href ? (
                      <Link key={b.id} href={b.href} title={title} className={cls} style={{ left: `${left}%`, width: `${width}%` }}>
                        {body}
                      </Link>
                    ) : (
                      <span key={b.id} title={title} className={cls} style={{ left: `${left}%`, width: `${width}%` }}>
                        {body}
                      </span>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-bold">{c.blocks}</h2>
        {blocks.length === 0 ? (
          <p className="text-muted">{c.noBlocks}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {blocks.map((b) => (
              <li key={b.id} className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3 sm:flex-row sm:items-center">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold">
                    {c.kinds[b.kind]} · {unitName(b.unitId)}
                  </span>
                  <span className="text-sm text-muted tabular">
                    {formatDayTime(b.from)} – {formatDayTime(b.to)}
                    {b.reason ? ` · ${b.reason}` : ""}
                  </span>
                </span>
                <EndBlockButton id={b.blockId!} maintenance={b.kind === "maintenance"} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
