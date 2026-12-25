import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { CircleAlert } from "lucide-react";
import { BackBar } from "@/components/admin/BackBar";
import { createAdminClient } from "@/lib/supabase/admin";
import { one } from "@/lib/cn";
import { formatDayTime, formatRs } from "@/lib/format";
import { getMessages } from "@/i18n";
import { fill, plural } from "@/i18n/fill";
import { parseRange } from "@/lib/booking/range";
import { NOT_COLLECTED } from "@/lib/booking/lost-gear";
import { getBookingSettings } from "@/lib/booking/quote";
import type { BookingStatus } from "@/lib/booking/service";
import { STATUS_LOOK, statusKind, type StatusKind } from "@/lib/booking/status-look";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { UnitLabelTools } from "@/components/admin/UnitLabelTools";
import { BookingStatusLabel } from "@/components/admin/BookingStatusLabel";

export const instant = false;
export const metadata: Metadata = { title: "Unit" };

/** One physical item: where it is now, its bookings, maintenance and the income it has earned. */
export default async function UnitPage({ params }: PageProps<"/admin/units/[id]">) {
  const me = await requireStaff(["owner", "staff"]);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const t = getMessages().admin;
  const u = t.unitPage;
  const db = createAdminClient();
  const { data: unit } = await db.from("units").select("id, serial_number, label, short_code, lost_at, lost_reason, condition, purchase_date, purchase_cost, notes, product_id, products (name), locations!location_id (name)").eq("id", id).maybeSingle();
  if (!unit) notFound();
  const [{ data: items }, { data: maint }, { data: res }] = await Promise.all([
    db.from("booking_items").select("line_total, bookings (code, status, pickup_at, return_at, customers (full_name))").eq("unit_id", id).limit(200),
    db.from("maintenance").select("id, reason, started_at, ended_at, cost").eq("unit_id", id).order("started_at", { ascending: false }).limit(50),
    db.from("unit_reservations").select("kind, period, bookings (code, status, pickup_at, return_at)").eq("unit_id", id).eq("active", true),
  ]);
  const now = new Date();
  const { graceHours } = await getBookingSettings();
  const rows = (items ?? [])
    .map((i) => ({ fee: i.line_total, b: one(i.bookings) }))
    .filter((x): x is { fee: number; b: NonNullable<typeof x.b> } => Boolean(x.b))
    .sort((x, y) => y.b.pickup_at.localeCompare(x.b.pickup_at));
  const waiting = rows.filter((x) => NOT_COLLECTED.includes(x.b.status));
  const earned = rows.filter((x) => ["picked_up", "returned", "closed"].includes(x.b.status));
  // Income: rental fee per item (deposits are never income).
  const income = earned.reduce((n, x) => n + x.fee, 0);
  const ranges = (res ?? []).map((r) => {
    const b = one(r.bookings);
    const kind: StatusKind = b ? statusKind({ status: b.status as BookingStatus, pickupAt: b.pickup_at, returnAt: b.return_at }, graceHours, now) : r.kind === "maintenance" ? "maintenance" : "block";
    return { kind, code: b?.code ?? null, range: parseRange(r.period as string) };
  }).filter((r) => r.range);
  const current = ranges.find((r) => r.range!.from <= now && r.range!.to > now);
  const next = ranges.filter((r) => r.range!.from > now).sort((x, y) => x.range!.from.getTime() - y.range!.from.getTime())[0];
  const cost = unit.purchase_cost;

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <BackBar href="/admin/scan" label={t.scan.title} />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold md:text-3xl">{one(unit.products)?.name}</h1>
        <p className="text-muted tabular">
          {unit.label ? `${unit.label} · ` : ""}
          {fill(u.serial, { serial: unit.serial_number })}
        </p>
        {me.role === "owner" && (
          <Link href={`/admin/gear/${unit.product_id}`} className="flex min-h-11 items-center self-start font-medium underline underline-offset-4">
            {u.edit}
          </Link>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-2 md:items-start md:gap-6">
          <div className="flex min-w-0 flex-col gap-4 order-2 md:gap-6">
            <section className="flex flex-col gap-2">
              <h2 className="text-xl font-bold">{u.bookings}</h2>
              {rows.length === 0 ? (
                <p className="text-muted">{u.noBookings}</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {rows.slice(0, 30).map((x) => (
                    <li key={x.b.code}>
                      <Link href={`/admin/bookings/${x.b.code}`} className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-line py-1">
                        <span>
                          {one(x.b.customers)?.full_name} <span className="text-muted">{x.b.code}</span>
                        </span>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-muted tabular">
                          {formatDayTime(new Date(x.b.pickup_at))}
                          <BookingStatusLabel status={x.b.status as BookingStatus} pickupAt={x.b.pickup_at} returnAt={x.b.return_at} graceHours={graceHours} now={now} size="tag" />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="flex flex-col gap-2">
              <h2 className="text-xl font-bold">{u.maintenance}</h2>
              {!maint?.length ? (
                <p className="text-muted">{u.noMaintenance}</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {maint.map((m) => (
                    <li key={m.id} className="flex flex-wrap justify-between gap-2 border-b border-line py-1">
                      <span>{m.reason}</span>
                      <span className="text-sm text-muted tabular">
                        {formatDayTime(new Date(m.started_at))}
                        {m.ended_at ? ` – ${formatDayTime(new Date(m.ended_at))}` : ""}
                        {m.cost ? ` · ${formatRs(m.cost)}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
        <div className="flex flex-wrap gap-2">
          {current ? (
            <StatusLabel {...STATUS_LOOK[current.kind]}>
              {u.now}: {t.calendar.kinds[current.kind]} {current.code ?? ""}
            </StatusLabel>
          ) : (
            <StatusLabel tone="success">{u.free}</StatusLabel>
          )}
        </div>
        <UnitLabelTools
          unitId={unit.id}
          shortCode={unit.short_code}
          isOwner={me.role === "owner"}
          lost={unit.lost_at ? { when: formatDayTime(new Date(unit.lost_at)), reason: unit.lost_reason } : null}
        />
        {unit.lost_at && waiting.length > 0 && (
          <section className="flex flex-col gap-2 rounded-card border border-danger/30 bg-danger-tint p-3">
            <p className="flex items-start gap-2 font-semibold text-danger">
              <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
              {t.lost.stillBooked}
            </p>
            {waiting.map((x) => (
              <Link key={x.b.code} href={`/admin/bookings/${x.b.code}`} className="flex min-h-11 items-center font-medium underline underline-offset-4">
                {one(x.b.customers)?.full_name} {x.b.code} · {formatDayTime(new Date(x.b.pickup_at))}
              </Link>
            ))}
          </section>
        )}
        {next && (
          <p>
            {u.next}: {t.calendar.kinds[next.kind]} {next.code ?? ""} · {formatDayTime(next.range!.from)}
          </p>
        )}

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-card border border-line bg-surface p-4">
          <dt className="text-muted">{u.condition}</dt>
          <dd>{t.gear.unitsSection.conditions[unit.condition as keyof typeof t.gear.unitsSection.conditions]}</dd>
          <dt className="text-muted">{u.location}</dt>
          <dd>{one(unit.locations)?.name}</dd>
          {unit.purchase_date && (
            <>
              <dt className="text-muted">{u.bought}</dt>
              <dd className="tabular">{unit.purchase_date}</dd>
            </>
          )}
          {me.role === "owner" && cost != null && (
            <>
              <dt className="text-muted">{u.cost}</dt>
              <dd className="tabular">{formatRs(cost)}</dd>
            </>
          )}
          {me.role === "owner" && (
            <>
              <dt className="text-muted">{u.income}</dt>
              <dd className="tabular">
                {formatRs(income)} · {plural(u.rentals, earned.length)}
                {cost ? ` · ${fill(u.payback, { percent: Math.round((income / cost) * 100) })}` : ""}
              </dd>
            </>
          )}
        </dl>
        </div>
      </div>
    </div>
  );
}
