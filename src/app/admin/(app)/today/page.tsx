import type { Metadata } from "next";
import Link from "next/link";
import { Clock, Phone } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { one } from "@/lib/cn";
import { colomboDateKey, colomboDateTime, formatDayTime, formatRs, formatTime } from "@/lib/format";
import { addDays } from "@/lib/dates";
import { getMessages } from "@/i18n";
import { stillNeeded, waCleanBody, waGuard, waLink, WA_FREE_AGAIN_HOURS } from "@/lib/messages/whatsapp";
import { FreeAgainQueue } from "@/components/admin/FreeAgainQueue";
import { emailCatalogue } from "@/lib/messages/catalogue";
import { fill } from "@/i18n/fill";
import { getBookingSettings } from "@/lib/booking/quote";
import { ButtonLink } from "@/components/ui/Button";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { BookingStatusLabel } from "@/components/admin/BookingStatusLabel";
import type { BookingStatus } from "@/lib/booking/service";

export const instant = false;
export const metadata: Metadata = { title: "Today" };

type Item = { id: string; unit_id: string | null; products: { name: string } | { name: string }[] | null; units: { serial_number: string } | { serial_number: string }[] | null };
type Row = {
  id: string;
  locations: { name: string } | { name: string }[] | null;
  code: string;
  status: string;
  pickup_at: string;
  return_at: string;
  is_demo: boolean;
  customers: { full_name: string; phone: string } | { full_name: string; phone: string }[] | null;
  booking_items: Item[] | null;
};

type Line = { key: string; code: string; name: string; detail: string; /** Other things to do on the same booking. */ more?: string[]; phone?: string; warn?: string; /** "Needs you" mixes bookings at every step, so each one shows its status. */ booking?: { status: BookingStatus; returnAt: string }; href: string; button: string; demo: boolean; items?: string[]; packed?: { n: number; total: number }; place?: string };

/** Lines that take the full width under the row on a phone. */
const hasExtra = (l: Line) => Boolean(l.packed || l.warn || l.items);

/** What comes first under "Needs you". */
const URGENT = { overdue: 0, request: 1, missed: 2, back: 3, refund: 4, message: 5 };

function gear(r: Row, withSerial = false): string[] {
  return (r.booking_items ?? []).map((i) => {
    const name = one(i.products)?.name ?? "";
    const serial = one(i.units)?.serial_number;
    return withSerial ? `${name} · ${serial ?? "—"}` : name;
  });
}

export default async function TodayPage() {
  const me = await requireStaff(["owner", "staff"]);
  const t = getMessages().admin;
  const a = t.today;
  const db = createAdminClient();
  const now = new Date();
  const todayKey = colomboDateKey(now);
  const startToday = colomboDateTime(todayKey, 0);
  const startTomorrow = colomboDateTime(addDays(todayKey, 1), 0);
  const startDayAfter = colomboDateTime(addDays(todayKey, 2), 0);
  const settings = await getBookingSettings();
  const graceMs = settings.graceHours * 3_600_000;

  const sel = "id, code, status, pickup_at, return_at, is_demo, locations (name), customers (full_name, phone), booking_items (id, unit_id, products (name), units (serial_number))";
  const [{ data: active }, { data: owed }, { data: ext }, { data: blocked }] = await Promise.all([
    db.from("bookings").select(sel).in("status", ["awaiting_review", "payment_review", "confirmed", "picked_up"]).lt("pickup_at", startDayAfter.toISOString()).order("pickup_at").limit(300),
    db.from("payments").select("id, amount, kind, bookings (code, status, return_at, is_demo, customers (full_name))").eq("status", "pending").in("kind", ["refund", "deposit_out"]).order("created_at"),
    db.from("extension_requests").select("id, new_return_at, bookings (code, status, return_at, is_demo, customers (full_name))").eq("status", "pending").order("created_at"),
    db.rpc("extend_overdue"),
  ]);
  // Review and slip checks have no date limit: load them separately so none is missed.
  const { data: waiting } = await db.from("bookings").select(sel).in("status", ["awaiting_review", "payment_review"]).gte("pickup_at", startDayAfter.toISOString()).order("pickup_at").limit(100);
  const { data: toCheck } = await db.from("bookings").select(sel).eq("status", "returned").order("return_at").limit(100);
  const rows = [...((active ?? []) as Row[]), ...((waiting ?? []) as Row[]), ...((toCheck ?? []) as Row[])];
  const nextAffected = new Map((((blocked ?? []) as { booking_code: string; blocked_by: string }[])).map((x) => [x.booking_code, x.blocked_by]));
  const who = (r: { customers: Row["customers"] }) => one(r.customers)?.full_name ?? "";

  // One row per booking: its most urgent job gives the button, the others are listed under it.
  const byCode = new Map<string, { rank: number; line: Line }>();
  const need = (rank: number, line: Line) => {
    const had = byCode.get(line.code);
    if (!had) return void byCode.set(line.code, { rank, line });
    const [first, second] = rank < had.rank ? [line, had.line] : [had.line, line];
    byCode.set(line.code, {
      rank: Math.min(rank, had.rank),
      line: { ...second, ...first, place: first.place ?? second.place, more: [...(first.more ?? []), second.detail, ...(second.more ?? [])] },
    });
  };
  for (const r of rows) {
    const base = { key: r.code, code: r.code, name: who(r), demo: r.is_demo, href: `/admin/bookings/${r.code}`, place: one(r.locations)?.name };
    const booking = { status: r.status as BookingStatus, returnAt: r.return_at };
    const pickup = fill(a.toApprove, { when: formatDayTime(new Date(r.pickup_at)), gear: gear(r).join(", ") });
    if (r.status === "awaiting_review" && me.role === "owner") need(URGENT.request, { ...base, detail: pickup, booking, button: a.open });
    if (r.status === "payment_review") need(URGENT.request, { ...base, detail: pickup, booking, button: a.open });
    if (r.status === "returned") need(URGENT.back, { ...base, detail: fill(a.backToCheck, { when: formatDayTime(new Date(r.return_at)) }), booking, href: `/admin/bookings/${r.code}/return`, button: a.checkGear });
    if (r.status === "picked_up" && new Date(r.return_at).getTime() + graceMs < now.getTime()) {
      const clash = nextAffected.get(r.code);
      need(URGENT.overdue, {
        ...base,
        phone: one(r.customers)?.phone,
        detail: fill(a.overdue, { when: formatDayTime(new Date(r.return_at)) }),
        warn: clash ? fill(a.nextAffected, { code: clash }) : undefined,
        booking,
        href: `/admin/bookings/${r.code}/return`,
        button: a.startReturn,
      });
    }
    if (r.status === "confirmed" && new Date(r.pickup_at) < startToday) {
      need(URGENT.missed, { ...base, detail: fill(a.missedPickup, { when: formatDayTime(new Date(r.pickup_at)) }), booking, button: a.open });
    }
  }
  for (const p of owed ?? []) {
    const b = one(p.bookings);
    if (!b) continue;
    need(URGENT.refund, { key: p.id, code: b.code, name: one(b.customers)?.full_name ?? "", demo: b.is_demo, detail: fill(a.moneyBack, { amount: formatRs(p.amount) }), href: `/admin/bookings/${b.code}#money`, button: a.markSent, booking: { status: b.status as BookingStatus, returnAt: b.return_at } });
  }
  for (const x of ext ?? []) {
    const b = one(x.bookings);
    if (!b) continue;
    need(URGENT.request, { key: x.id, code: b.code, name: one(b.customers)?.full_name ?? "", demo: b.is_demo, detail: fill(a.extension, { when: formatDayTime(new Date(x.new_return_at)) }), href: `/admin/bookings/${b.code}#extension`, button: a.decide, booking: { status: b.status as BookingStatus, returnAt: b.return_at } });
  }

  // One-tap WhatsApp messages waiting to be sent (still needed for the booking's current step).
  const { data: waTodo } = await db
    .from("message_log")
    .select("id, template, bookings (code, status, return_at, is_demo, customers (full_name))")
    .eq("channel", "whatsapp")
    .in("status", ["queued", "opened"])
    .order("created_at")
    .limit(100);
  const labels = Object.fromEntries(emailCatalogue().map((c) => [c.id, c.label]));
  const waByBooking = new Map<string, { name: string; demo: boolean; labels: string[]; booking: NonNullable<Line["booking"]> }>();
  for (const m of waTodo ?? []) {
    const b = one(m.bookings);
    if (m.template === "free_again" && !b) continue; // listed on its own below
    if (!b || !stillNeeded(m.template, b.status)) continue;
    const g = waByBooking.get(b.code) ?? { name: one(b.customers)?.full_name ?? "", demo: Boolean(b.is_demo), labels: [] as string[], booking: { status: b.status as BookingStatus, returnAt: b.return_at } };
    g.labels.push(labels[m.template] ?? m.template);
    waByBooking.set(b.code, g);
  }
  for (const [code, g] of waByBooking) {
    need(URGENT.message, { key: `wa-${code}`, code, name: g.name, demo: g.demo, detail: `${a.whatsapp}: ${g.labels.join(" · ")}`, href: `/admin/bookings/${code}`, button: a.sendWhatsapp, booking: g.booking });
  }

  const needs = [...byCode.values()].sort((p, q) => p.rank - q.rank).map((n) => n.line);

  // Packed: items scanned in Prepare (the unit still on the booking).
  const soon = rows.filter((r) => r.status === "confirmed" && new Date(r.pickup_at) < startDayAfter);
  const { data: prepScans } = soon.length
    ? await db.from("scan_events").select("booking_item_id, unit_id").eq("purpose", "prepare").eq("result", "ok").in("booking_id", soon.map((r) => r.id))
    : { data: [] };
  const packed = (r: Row) => {
    const items = (r.booking_items ?? []).filter((i) => i.unit_id);
    const n = items.filter((i) => (prepScans ?? []).some((x) => x.booking_item_id === i.id && x.unit_id === i.unit_id)).length;
    return n ? { n, total: items.length } : undefined;
  };

  const inDay = (iso: string, from: Date, to: Date) => new Date(iso) >= from && new Date(iso) < to;
  const pickups: Line[] = rows
    .filter((r) => r.status === "confirmed" && inDay(r.pickup_at, startToday, startTomorrow))
    .map((r) => ({ key: r.code, code: r.code, name: who(r), demo: r.is_demo, place: one(r.locations)?.name, detail: `${formatTime(new Date(r.pickup_at))} · ${gear(r).join(", ")}`, href: `/admin/bookings/${r.code}/pickup`, button: a.startPickup, packed: packed(r) }));
  const returns: Line[] = rows
    .filter((r) => r.status === "picked_up" && inDay(r.return_at, startToday, startTomorrow) && new Date(r.return_at).getTime() + graceMs >= now.getTime())
    .map((r) => ({ key: r.code, code: r.code, name: who(r), demo: r.is_demo, place: one(r.locations)?.name, detail: `${formatTime(new Date(r.return_at))} · ${gear(r).join(", ")}`, href: `/admin/bookings/${r.code}/return`, button: a.startReturn }));
  const prepare: Line[] = rows
    .filter((r) => r.status === "confirmed" && inDay(r.pickup_at, startTomorrow, startDayAfter))
    .map((r) => ({ key: r.code, code: r.code, name: who(r), demo: r.is_demo, place: one(r.locations)?.name, detail: fill(a.at, { time: formatTime(new Date(r.pickup_at)) }), items: gear(r, true), href: "/admin/scan?mode=prepare", button: a.scanToPack, packed: packed(r) }));

  const sections: { title: string; lines: Line[]; empty: string }[] = [
    { title: a.needsYou, lines: needs, empty: a.nothing },
    { title: a.pickups, lines: pickups, empty: a.none },
    { title: a.returns, lines: returns, empty: a.none },
    { title: a.prepare, lines: prepare, empty: a.none },
  ];

  // "Tell me when it's free": WhatsApp messages with no booking yet.
  const { data: freeAgain } = await db
    .from("message_log")
    .select("id, recipient, body, status, created_at")
    .eq("channel", "whatsapp")
    .eq("template", "free_again")
    .in("status", ["queued", "opened"])
    .order("created_at")
    .limit(50);
  const guard = await waGuard(now);

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <h1 className="text-2xl font-bold md:text-3xl">{a.title}</h1>
      {sections.map((s) => (
        // An empty section is one short line, so the ones with work in them stay high on the screen.
        <section key={s.title} className={s.lines.length ? "flex flex-col gap-2" : "flex flex-wrap items-baseline gap-x-3"}>
          <h2 className={s.lines.length ? "text-xl font-bold" : "font-bold"}>
            {s.title} {s.lines.length > 0 && <span className="text-muted">({s.lines.length})</span>}
          </h2>
          {s.lines.length === 0 ? (
            <p className="text-muted">{s.empty}</p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
              {s.lines.map((l) => (
                // Text on the left; button on the right. The status is a small tag by the code on phones, and sits beside the button on wider screens.
                // The name's link covers the whole row; the button sits above it.
                <li key={l.key} className="relative flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5 hover:bg-hover sm:py-2">
                  {/* With large text there is no room side by side: the button then drops under the words. */}
                  <div className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
                  <Link href={`/admin/bookings/${l.code}`} className="flex min-w-0 flex-col gap-x-2 gap-y-0.5 outline-offset-[-2px] after:absolute after:inset-0 sm:flex-row sm:flex-wrap sm:items-center">
                    <span className="font-semibold break-words">{l.name}</span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <span className="tracking-wide whitespace-nowrap text-muted">{l.code}</span>
                      {l.booking && (
                        <span className="flex sm:hidden">
                          <BookingStatusLabel {...l.booking} graceHours={settings.graceHours} now={now} size="tag" className="whitespace-nowrap" />
                        </span>
                      )}
                      {l.place && <span className="rounded bg-off-white px-1.5 text-xs font-semibold">{l.place}</span>}
                      {l.demo && <span className="rounded bg-off-white px-1.5 text-xs font-semibold text-muted">DEMO</span>}
                    </span>
                  </Link>
                    <span className="text-sm text-muted tabular">{l.detail}</span>
                    {l.more?.map((m) => (
                      <span key={m} className="text-sm text-muted">
                        {m}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 max-sm:flex-col max-sm:items-stretch sm:gap-3">
                    {l.booking && (
                      <span className="hidden sm:flex">
                        <BookingStatusLabel {...l.booking} graceHours={settings.graceHours} now={now} className="whitespace-nowrap" />
                      </span>
                    )}
                    <ButtonLink href={l.href} variant="secondary" className="relative z-1 whitespace-nowrap">
                      {l.button}
                    </ButtonLink>
                    {l.phone && (
                      <a href={`tel:${l.phone}`} aria-label={`${a.call} ${l.name}`} className="relative z-1 flex min-h-11 items-center justify-center gap-2 rounded-card border border-line bg-surface px-3 font-medium hover:bg-hover sm:order-first">
                        <Phone aria-hidden className="size-5" />
                        {a.call}
                      </a>
                    )}
                  </div>
                  {hasExtra(l) && (
                    <div className="flex min-w-0 basis-full flex-col gap-0.5">
                      {l.packed && (
                        <StatusLabel tone={l.packed.n === l.packed.total ? "success" : "neutral"} Icon={l.packed.n === l.packed.total ? undefined : Clock} className="self-start">
                          {l.packed.n === l.packed.total ? a.packed : fill(a.packedSome, l.packed)}
                        </StatusLabel>
                      )}
                      {l.warn && <span className="text-sm font-medium text-danger">{l.warn}</span>}
                      {l.items && (
                        <ul className="text-sm tabular">
                          {l.items.map((i, n) => (
                            <li key={n}>{i}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      {(freeAgain ?? []).length > 0 && (
        <FreeAgainQueue
          rows={(freeAgain ?? []).map((m) => {
            const body = waCleanBody(m.body ?? "");
            return { id: m.id, phone: m.recipient, body, href: waLink(m.recipient, body), opened: m.status === "opened", blocked: now.getTime() - new Date(m.created_at).getTime() > WA_FREE_AGAIN_HOURS * 3_600_000 ? ("old" as const) : guard.block(m.recipient, { automatic: true }) };
          })}
        />
      )}
    </div>
  );
}
