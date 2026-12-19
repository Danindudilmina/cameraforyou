import Link from "next/link";
import { ArrowLeft, ArrowRight, Ban, Camera, Check, ChevronLeft, ChevronRight, Clock, TriangleAlert, Wrench } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { AutoSubmitDate } from "@/components/admin/AutoSubmit";
import { inputClass } from "@/components/ui/styles";
import { cn } from "@/lib/cn";
import { formatDayTime, formatTime } from "@/lib/format";
import { addDays, longDayLabel, weekdayMonFirst } from "@/lib/dates";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { BlockForm, EndBlockButton } from "@/components/admin/BlockForm";
import type { CalBar, CalKind, CalParams, CalendarData } from "@/lib/calendar-data";

const DAY_MS = 86_400_000;
const LANE_PX = 48;

/** Each status: a tinted bar with a strong left edge and its own icon (never colour alone). */
const barStyle: Record<CalKind, string> = {
  rental: "border-l-4 border-ink bg-ink/10 text-ink",
  hold: "border border-l-4 border-dashed border-ink/60 bg-surface text-ink",
  maintenance: "border-l-4 border-info bg-info-tint text-info",
  block: "border-l-4 border-muted bg-off-white text-muted",
  overdue: "border-l-4 border-danger bg-danger-tint text-danger",
};

const kindIcon: Record<CalKind, LucideIcon> = { rental: Camera, hold: Clock, maintenance: Wrench, block: Ban, overdue: TriangleAlert };

const SPANS = [7, 14, 28] as const;
const minWidth: Record<number, string> = { 7: "min-w-[700px]", 14: "min-w-[1320px]", 28: "min-w-[1880px]" };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayNum = (k: string) => Number(k.slice(8, 10));
const monthOf = (k: string) => MONTHS[Number(k.slice(5, 7)) - 1];

function href(base: string, p: CalParams, change: Partial<CalParams>) {
  const n = { ...p, ...change };
  const s = new URLSearchParams({ from: n.from, day: n.day });
  if (n.span !== 7) s.set("span", String(n.span));
  if (n.place) s.set("place", n.place);
  if (n.busyOnly) s.set("busy", "1");
  return `${base}?${s}`;
}

/** Puts bars that would overlap on screen into separate lanes (rows) so none hides another. */
function lanes(bars: CalBar[], col: (d: Date) => number) {
  const ends: number[] = [];
  return bars
    .slice()
    .sort((a, b) => a.from.getTime() - b.from.getTime())
    .map((b) => {
      const s = col(b.from);
      const e = Math.max(col(b.to), s + 1);
      let lane = ends.findIndex((x) => x <= s + 0.001);
      if (lane === -1) lane = ends.length;
      ends[lane] = e;
      return { b, s, e, lane };
    });
}

function Chip({ active, href: to, children }: { active: boolean; href: string; children: React.ReactNode }) {
  return (
    <Link
      href={to}
      aria-current={active ? "true" : undefined}
      className={cn(
        "flex min-h-11 shrink-0 items-center rounded-full border px-4 font-medium whitespace-nowrap",
        active ? "border-ink bg-ink text-surface" : "border-line bg-surface hover:border-ink",
      )}
    >
      {children}
    </Link>
  );
}

export function CalendarView({ d, base = "/admin/calendar" }: { d: CalendarData; base?: string }) {
  const c = getMessages().admin.calendar;
  const { p, todayKey, days, start, end, dayStart, dayEnd, products, bars, places } = d;
  const span = p.span;
  const col = (x: Date) => Math.max(0, Math.min(span, (x.getTime() - start.getTime()) / DAY_MS));
  const unitCount = products.reduce((n, g) => n + g.units.length, 0);
  const blocks = bars.filter((b) => b.blockId && b.to > d.now).sort((x, y) => x.from.getTime() - y.from.getTime());
  const unitLabel = (id: string) => d.allUnits.find((u) => u.id === id)?.label ?? "";
  const rangeLabel = `${dayNum(days[0])} ${monthOf(days[0])} – ${dayNum(days[span - 1])} ${monthOf(days[span - 1])}`;
  const barTitle = (b: CalBar) => `${c.kinds[b.kind]}: ${b.who}${b.code ? ` (${b.code})` : ""}, ${formatDayTime(b.from)} – ${formatDayTime(b.to)}`;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{c.title}</h1>
        <BlockForm units={d.allUnits} today={todayKey} />
      </div>

      {/* Filters: branch and "only busy" */}
      <div className="flex flex-col gap-2">
        {places.length > 1 && (
          <nav aria-label={c.branch} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            <Chip active={!p.place} href={href(base, p, { place: null })}>
              {c.allBranches}
            </Chip>
            {places.map((l) => (
              <Chip key={l.slug} active={p.place === l.slug} href={href(base, p, { place: l.slug })}>
                {l.name}
              </Chip>
            ))}
          </nav>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted">{c.legend}</span>
            <ul aria-label={c.legend} className="flex flex-wrap items-center gap-2 text-sm">
              {(Object.keys(barStyle) as CalKind[]).map((k) => {
                const Icon = kindIcon[k];
                return (
                  <li key={k} className={cn("flex h-7 items-center gap-1.5 rounded pr-2.5 pl-2 font-medium", barStyle[k])}>
                    <Icon aria-hidden className="size-3.5 shrink-0" />
                    {c.kinds[k]}
                  </li>
                );
              })}
            </ul>
          </div>
          <Link href={href(base, p, { busyOnly: !p.busyOnly })} role="checkbox" aria-checked={p.busyOnly} className="flex min-h-11 items-center gap-3 font-medium sm:ml-auto">
            <span aria-hidden className={cn("flex size-6 shrink-0 items-center justify-center rounded border-2", p.busyOnly ? "border-magenta bg-magenta text-white" : "border-muted bg-surface")}>
              {p.busyOnly && <Check className="size-4" strokeWidth={3} />}
            </span>
            {c.busyOnly}
          </Link>
        </div>
      </div>

      {unitCount === 0 && <p className="text-muted">{p.busyOnly ? c.nothingBooked : p.place ? c.noUnitsHere : c.noUnits}</p>}

      {/* Phones: one day at a time, grouped by gear. */}
      <section className="flex flex-col gap-3 md:hidden">
        <div className="flex items-center justify-between gap-2">
          <Link href={href(base, p, { day: addDays(p.day, -1) })} aria-label={c.prevDay} className="flex size-11 items-center justify-center rounded-card border border-line">
            <ChevronLeft aria-hidden className="size-5" />
          </Link>
          <div className="flex flex-col items-center text-center">
            <span className="font-semibold">{longDayLabel(p.day).replace(/ \d{4}$/, "")}</span>
            {p.day !== todayKey && (
              <Link href={href(base, p, { day: todayKey, from: todayKey })} className="flex min-h-8 items-center text-sm underline underline-offset-4">
                {c.backToToday}
              </Link>
            )}
          </div>
          <Link href={href(base, p, { day: addDays(p.day, 1) })} aria-label={c.nextDay} className="flex size-11 items-center justify-center rounded-card border border-line">
            <ChevronRight aria-hidden className="size-5" />
          </Link>
        </div>
        <form action={base} className="flex flex-col gap-1">
          <label htmlFor="cal-day" className="text-sm text-muted">
            {c.pickDay}
          </label>
          <AutoSubmitDate id="cal-day" name="day" defaultValue={p.day} key={p.day} required className={inputClass} />
          <input type="hidden" name="from" value={p.from} />
          {span !== 7 && <input type="hidden" name="span" value={span} />}
          {p.place && <input type="hidden" name="place" value={p.place} />}
          {p.busyOnly && <input type="hidden" name="busy" value="1" />}
        </form>
        {products.map((g) => (
          <div key={g.name} className="flex flex-col rounded-card border border-line bg-surface">
            <h2 className="border-b border-line px-3 py-2 font-semibold">{g.name}</h2>
            <ul className="flex flex-col">
              {g.units.map((u) => {
                const mine = bars.filter((b) => b.unitId === u.id && b.from < dayEnd && b.to > dayStart).sort((a, b) => a.from.getTime() - b.from.getTime());
                return (
                  <li key={u.id} className="flex flex-col gap-1.5 border-b border-line px-3 py-2 last:border-b-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium">{u.short}</span>
                      {!p.place && places.length > 1 && <span className="text-sm text-muted">{u.place}</span>}
                    </div>
                    {mine.length === 0 ? (
                      <span className="text-sm text-success">{c.freeAllDay}</span>
                    ) : (
                      mine.map((b) => {
                        const Icon = kindIcon[b.kind];
                        const body = (
                          <>
                            <Icon aria-hidden className="size-4 shrink-0" />
                            <span className="flex min-w-0 flex-col">
                              <span className="truncate font-semibold">
                                {b.code ? `${b.who} · ${b.code}` : b.who || c.kinds[b.kind]}
                              </span>
                              <span className="text-xs tabular opacity-80">
                                {c.kinds[b.kind]} · {b.from > dayStart ? formatTime(b.from, "compact") : c.earlierDay} – {b.to < dayEnd ? formatTime(b.to, "compact") : c.laterDay}
                              </span>
                            </span>
                          </>
                        );
                        const cls = cn("flex min-h-12 items-center gap-2 rounded px-2 py-1 text-sm", barStyle[b.kind]);
                        return b.href ? (
                          <Link key={b.id} href={b.href} className={cls}>
                            {body}
                          </Link>
                        ) : (
                          <div key={b.id} className={cls}>
                            {body}
                          </div>
                        );
                      })
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>

      {/* Tablets and computers: gear down the side, days across. */}
      <section className="hidden flex-col gap-3 md:flex">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={href(base, p, { from: addDays(p.from, -span) })} className="flex min-h-11 items-center gap-1 rounded-card border border-line px-3 font-medium">
            <ChevronLeft aria-hidden className="size-5" />
            {c.earlier}
          </Link>
          <Link href={href(base, p, { from: todayKey, day: todayKey })} className="flex min-h-11 items-center rounded-card border border-line px-3 font-medium">
            {c.today}
          </Link>
          <Link href={href(base, p, { from: addDays(p.from, span) })} className="flex min-h-11 items-center gap-1 rounded-card border border-line px-3 font-medium">
            {c.later}
            <ChevronRight aria-hidden className="size-5" />
          </Link>
          <form action={base} className="flex items-center gap-2">
            <label htmlFor="cal-from" className="text-sm text-muted">
              {c.startFrom}
            </label>
            <AutoSubmitDate id="cal-from" name="from" defaultValue={p.from} key={p.from} required className={cn(inputClass, "w-auto")} />
            {span !== 7 && <input type="hidden" name="span" value={span} />}
            {p.place && <input type="hidden" name="place" value={p.place} />}
            {p.busyOnly && <input type="hidden" name="busy" value="1" />}
            <noscript>
              <button type="submit" className="min-h-11 rounded-card border border-line px-3 font-medium">
                {c.go}
              </button>
            </noscript>
          </form>
          <span className="px-2 font-semibold tabular">{rangeLabel}</span>
          <div className="ml-auto flex gap-1 rounded-card border border-line p-1" role="group" aria-label={c.show}>
            {SPANS.map((n) => (
              <Link
                key={n}
                href={href(base, p, { span: n })}
                aria-current={span === n ? "true" : undefined}
                className={cn("flex min-h-9 items-center rounded px-3 text-sm font-medium", span === n ? "bg-ink text-surface" : "hover:bg-off-white")}
              >
                {n === 7 ? c.oneWeek : n === 14 ? c.twoWeeks : c.fourWeeks}
              </Link>
            ))}
          </div>
        </div>

        {unitCount > 0 && (
          <div className="overflow-x-auto rounded-card border border-line bg-surface">
            <div className={cn("-mb-px", minWidth[span])}>
              {/* Day header */}
              <div className="sticky top-0 z-10 grid grid-cols-[200px_1fr] border-b border-line bg-surface">
                <div className="sticky left-0 z-10 flex items-end border-r border-line bg-surface p-2 text-sm font-semibold">{c.unit}</div>
                <div className="grid" style={{ gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))` }}>
                  {days.map((k, i) => {
                    const wd = weekdayMonFirst(k);
                    const isToday = k === todayKey;
                    return (
                      <div key={k} className={cn("flex flex-col items-center border-l border-line py-1.5 leading-tight", wd >= 5 && "bg-off-white", isToday && "bg-magenta-tint")}>
                        <span className={cn("text-xs", isToday ? "font-semibold text-magenta-dark" : "text-muted")}>{isToday ? c.todayShort : WEEKDAYS[wd]}</span>
                        <span className="text-lg font-semibold tabular">{dayNum(k)}</span>
                        <span className="text-xs text-muted">{i === 0 || dayNum(k) === 1 ? monthOf(k) : " "}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {products.map((g) => (
                <div key={g.name}>
                  {g.units.length > 1 && (
                    <div className="border-b border-line bg-off-white px-2 py-1.5 text-sm font-semibold">
                      <span className="sticky left-2">{g.name}</span>
                    </div>
                  )}
                  {g.units.map((u) => {
                    const placed = lanes(
                      bars.filter((b) => b.unitId === u.id && b.to > start && b.from < end),
                      col,
                    );
                    const laneCount = Math.max(1, ...placed.map((x) => x.lane + 1));
                    return (
                      <div key={u.id} className="grid grid-cols-[200px_1fr] border-b border-line">
                        <div className="sticky left-0 z-[5] flex flex-col justify-center border-r border-line bg-surface px-2 py-1 text-sm">
                          {g.units.length === 1 ? (
                            <>
                              <span className="font-semibold">{g.name}</span>
                              <span className="text-xs text-muted">
                                {u.short}
                                {!p.place && places.length > 1 ? ` · ${u.place}` : ""}
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="font-medium">{u.short}</span>
                              {!p.place && places.length > 1 && <span className="text-xs text-muted">{u.place}</span>}
                            </>
                          )}
                        </div>
                        <div className="relative" style={{ height: laneCount * LANE_PX + 8 }}>
                          <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))` }}>
                            {days.map((k) => (
                              <div key={k} className={cn("border-l border-line", weekdayMonFirst(k) >= 5 && "bg-off-white/70", k === todayKey && "bg-magenta-tint/60")} />
                            ))}
                          </div>
                          {placed.map(({ b, s, e, lane }) => {
                            const BarIcon = kindIcon[b.kind];
                            const cutStart = b.from < start;
                            const cutEnd = b.to > end;
                            const style = { left: `calc(${(s / span) * 100}% + 2px)`, width: `calc(${((e - s) / span) * 100}% - 4px)`, top: 4 + lane * LANE_PX, height: LANE_PX - 4 };
                            const cls = cn("absolute flex items-center gap-1 overflow-hidden rounded px-1.5 text-xs leading-tight", barStyle[b.kind], b.href && "hover:outline-2 hover:outline-magenta focus-visible:outline-2 focus-visible:outline-magenta");
                            const body = (
                              <>
                                {cutStart && <ArrowLeft aria-hidden className="size-3 shrink-0" />}
                                <BarIcon aria-hidden className="size-3.5 shrink-0" />
                                <span className="flex min-w-0 flex-col">
                                  <span className="truncate font-semibold">{b.kind === "overdue" ? `${c.kinds.overdue}: ${b.who}` : b.who || c.kinds[b.kind]}</span>
                                  <span className="truncate opacity-80 tabular">{b.code ?? (cutStart ? "" : formatTime(b.from, "compact"))}{b.code && !cutStart ? ` · ${formatTime(b.from, "compact")}` : ""}</span>
                                </span>
                                {cutEnd && <ArrowRight aria-hidden className="ml-auto size-3 shrink-0" />}
                              </>
                            );
                            return b.href ? (
                              <Link key={b.id} href={b.href} title={barTitle(b)} aria-label={barTitle(b)} className={cls} style={style}>
                                {body}
                              </Link>
                            ) : (
                              <span key={b.id} title={barTitle(b)} className={cls} style={style}>
                                {body}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
        <p className="text-sm text-muted">{c.barHint}</p>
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
                    {c.kinds[b.kind]} · {unitLabel(b.unitId)}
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
      <span className="sr-only">{fill(c.unitsShown, { n: unitCount })}</span>
    </div>
  );
}
