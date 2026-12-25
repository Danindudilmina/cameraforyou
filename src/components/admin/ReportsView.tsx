import Link from "next/link";
import { Download } from "lucide-react";
import { REPORT_RANGES, type ReportRange, type Reports } from "@/lib/reports-data";
import { formatRs } from "@/lib/format";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";

const monthName = (key: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}-01T00:00:00Z`));

/** The Reports screen (phone first: lists, not wide tables). */
export function ReportsView({ r, range, deposits }: { r: Reports; range: ReportRange; /** Off while deposits are off and none is held. */ deposits: boolean }) {
  const t = getMessages().admin.reports;
  const used = r.use.filter((u) => u.rentals > 0);
  const csv = (kind: string) => `/admin/reports/csv?kind=${kind}&months=${range}`;
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
          <p className="text-muted">{deposits ? t.intro : t.introPlain}</p>
        </div>
        <nav aria-label={t.rangeLabel} className="grid grid-cols-3 gap-2 sm:flex">
          {REPORT_RANGES.map((n) => (
            <Link
              key={n}
              href={`/admin/reports?months=${n}`}
              aria-current={n === range ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center justify-center rounded-card border px-3 font-medium whitespace-nowrap",
                n === range ? "border-ink bg-ink text-surface" : "border-line bg-surface hover:border-ink",
              )}
            >
              {fill(t.lastMonths, { n })}
            </Link>
          ))}
        </nav>
        {r.hasDemo && <p className="text-sm text-muted">{t.demoNote}</p>}
      </div>

      <dl className={cn("grid grid-cols-2 gap-2 md:gap-3", deposits ? "md:grid-cols-4" : "max-md:*:first:col-span-2 md:grid-cols-3")}>
        <Tile label={t.tiles.income} value={formatRs(r.totals.income)} />
        <Tile label={t.tiles.bookings} value={String(r.totals.bookings)} />
        <Tile label={t.tiles.cancelled} value={String(r.totals.cancelled)} />
        {deposits && <Tile label={t.tiles.deposits} value={formatRs(r.totals.depositsHeld)} />}
      </dl>

      <Section title={t.income.title} help={t.income.help} csvHref={csv("income")} csvLabel={t.csv}>
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {[...r.income].reverse().map((m) => (
            <li key={m.month} className="flex flex-col gap-0.5 px-3 py-2 sm:px-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">{monthName(m.month)}</span>
                <span className="font-semibold tabular-nums">{formatRs(m.income)}</span>
              </div>
              <span className="text-sm text-muted tabular-nums">
                {fill(t.income.line, { rental: formatRs(m.rental), charges: formatRs(m.charges), refunds: formatRs(m.refunds) })}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t.bookings.title} help={t.bookings.help} csvHref={csv("bookings")} csvLabel={t.csv}>
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {[...r.bookings].reverse().map((m) => (
            <li key={m.month} className="flex flex-col gap-0.5 px-3 py-2 sm:px-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">{monthName(m.month)}</span>
                <span className="font-semibold tabular-nums">{fill(t.bookings.made, { n: m.made })}</span>
              </div>
              <span className="text-sm text-muted tabular-nums">
                {fill(t.bookings.line, { ahead: m.goingAhead, cancelled: m.cancelled, noShow: m.noShow, other: m.expiredOrRejected })}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t.gear.title} help={t.gear.help} csvHref={csv("gear")} csvLabel={t.csv}>
        {used.length === 0 ? (
          <p className="text-muted">{t.gear.none}</p>
        ) : (
          <ul className="divide-y divide-line rounded-card border border-line bg-surface">
            {used.slice(0, 30).map((u) => (
              <li key={u.id} className="flex flex-col gap-0.5 px-3 py-2 sm:px-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 font-semibold break-words">{u.product}</span>
                  <span className="shrink-0 font-semibold tabular-nums">{fill(t.gear.rentals, { n: u.rentals })}</span>
                </div>
                <span className="text-sm break-words text-muted">
                  {u.label} · {u.place}
                </span>
                <span className="text-sm text-muted tabular-nums">
                  {fill(t.gear.line, { days: u.days, earned: formatRs(u.earned) })}
                  {u.paidBackPercent !== null && ` · ${fill(t.gear.paidBack, { p: u.paidBackPercent })}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {r.wanted.length > 0 && (
        <Section title={t.wanted.title} help={t.wanted.help} csvHref={csv("wanted")} csvLabel={t.csv}>
          <ul className="divide-y divide-line rounded-card border border-line bg-surface">
            {r.wanted.slice(0, 20).map((w) => (
              <li key={w.product} className="flex items-baseline justify-between gap-3 px-3 py-2 sm:px-4">
                <span className="min-w-0 font-semibold break-words">{w.product}</span>
                <span className="shrink-0 text-sm text-muted tabular">{fill(t.wanted.line, { asked: w.asked, told: w.told })}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {r.searched.length > 0 && (
        <Section title={t.searched.title} help={t.searched.help} csvHref={csv("searches")} csvLabel={t.csv}>
          <ul className="divide-y divide-line rounded-card border border-line bg-surface">
            {r.searched.slice(0, 20).map((s) => (
              <li key={s.words} className="flex items-baseline justify-between gap-3 px-3 py-2 sm:px-4">
                <span className="min-w-0 font-semibold break-words">{s.words}</span>
                <span className="shrink-0 text-sm text-muted tabular">{fill(t.searched.line, { times: s.times, none: s.noGear, booked: s.bookedOut })}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {deposits && (
      <Section title={t.deposits.title} help={t.deposits.help} csvHref={csv("deposits")} csvLabel={t.csv}>
        {r.deposits.length === 0 ? (
          <p className="text-muted">{t.deposits.none}</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {r.deposits.map((d) => (
              <li key={d.booking_id}>
                <Link href={`/admin/bookings/${d.code}`} className="flex min-h-14 items-center justify-between gap-3 px-3 py-2 sm:px-4 outline-offset-[-2px] hover:bg-hover">
                  <span className="flex min-w-0 flex-col">
                    <span className="font-semibold">{d.code}</span>
                    <span className="text-sm break-words text-muted">{d.customer}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatRs(d.held)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
      )}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-card border border-line bg-surface p-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}

function Section({ title, help, csvHref, csvLabel, children }: { title: string; help: string; csvHref: string; csvLabel: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-bold">{title}</h2>
          <p className="text-sm text-muted">{help}</p>
        </div>
        <a href={csvHref} download className="flex min-h-11 items-center gap-2 rounded-card border border-muted/70 bg-surface px-4 font-semibold hover:border-ink">
          <Download aria-hidden className="size-5" />
          {csvLabel}
        </a>
      </div>
      {children}
    </section>
  );
}
