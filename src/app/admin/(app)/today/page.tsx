import type { Metadata } from "next";
import Link from "next/link";
import { Truck } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn, one } from "@/lib/cn";
import { colomboDateKey, colomboDateTime, formatDayTime, formatRs, formatTime } from "@/lib/format";
import { addDays } from "@/lib/dates";
import { getMessages } from "@/i18n";
import { stillNeeded, waCleanBody, waGuard, waLink, WA_FREE_AGAIN_HOURS } from "@/lib/messages/whatsapp";
import { FreeAgainQueue } from "@/components/admin/FreeAgainQueue";
import { emailCatalogue } from "@/lib/messages/catalogue";
import { fill } from "@/i18n/fill";
import { getPlaces } from "@/lib/catalogue/data";
import { MAIN_PLACE } from "@/lib/catalogue/place";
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
  locations: { name: string; slug: string } | { name: string; slug: string }[] | null;
  code: string;
  status: string;
  pickup_at: string;
  return_at: string;
  is_demo: boolean;
  customers: { full_name: string } | { full_name: string }[] | null;
  booking_items: Item[] | null;
};

type Line = { key: string; code: string; name: string; detail: string; warn?: string; tone?: "danger"; /** "Needs you" mixes bookings at every step, so each one shows its status. */ booking?: { status: BookingStatus; returnAt: string }; href: string; button: string; demo: boolean; items?: string[]; packed?: { n: number; total: number }; place?: string; /** Shared gear: where it must be carried. */ move?: string };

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

  const sel = "id, code, status, pickup_at, return_at, is_demo, locations (name, slug), customers (full_name), booking_items (id, unit_id, products (name), units (serial_number))";
  const [{ data: active }, { data: owed }, { data: ext }, { data: blocked }] = await Promise.all([
    db.from("bookings").select(sel).in("status", ["awaiting_review", "payment_review", "confirmed", "picked_up"]).lt("pickup_at", startDayAfter.toISOString()).order("pickup_at").limit(300),
    db.from("payments").select("id, amount, kind, bookings (code, status, return_at, is_demo, customers (full_name))").eq("status", "pending").in("kind", ["refund", "deposit_out"]).order("created_at"),
    db.from("extension_requests").select("id, new_return_at, bookings (code, status, return_at, is_demo, customers (full_name))").eq("status", "pending").order("created_at"),
    db.rpc("extend_overdue"),
  ]);
  // Review and slip checks have no date limit: load them separately so none is missed.
  const { data: waiting } = await db.from("bookings").select(sel).in("status", ["awaiting_review", "payment_review"]).gte("pickup_at", startDayAfter.toISOString()).order("pickup_at").limit(100);
  const rows = [...((active ?? []) as Row[]), ...((waiting ?? []) as Row[])];
  const nextAffected = new Map((((blocked ?? []) as { booking_code: string; blocked_by: string }[])).map((x) => [x.booking_code, x.blocked_by]));
  const who = (r: { customers: Row["customers"] }) => one(r.customers)?.full_name ?? "";

  const needs: Line[] = [];
  for (const r of rows) {
    const base = { key: r.code, code: r.code, name: who(r), demo: r.is_demo, href: `/admin/bookings/${r.code}`, place: one(r.locations)?.name };
    const booking = { status: r.status as BookingStatus, returnAt: r.return_at };
    if (r.status === "awaiting_review" && me.role === "owner") needs.push({ ...base, detail: `${formatDayTime(new Date(r.pickup_at))} · ${gear(r).join(", ")}`, booking, button: a.open });
    if (r.status === "payment_review") needs.push({ ...base, detail: `${formatDayTime(new Date(r.pickup_at))} · ${gear(r).join(", ")}`, booking, button: a.open });
    if (r.status === "picked_up" && new Date(r.return_at).getTime() + graceMs < now.getTime()) {
      const clash = nextAffected.get(r.code);
      needs.push({
        ...base,
        detail: fill(a.overdue, { when: formatDayTime(new Date(r.return_at)) }),
        warn: clash ? fill(a.nextAffected, { code: clash }) : undefined,
        booking,
        href: `/admin/bookings/${r.code}/return`,
        button: a.startReturn,
      });
    }
    if (r.status === "confirmed" && new Date(r.pickup_at) < startToday) {
      needs.push({ ...base, detail: fill(a.missedPickup, { when: formatDayTime(new Date(r.pickup_at)) }), tone: "danger", button: a.open });
    }
  }
  for (const p of owed ?? []) {
    const b = one(p.bookings);
    if (!b) continue;
    needs.push({ key: p.id, code: b.code, name: one(b.customers)?.full_name ?? "", demo: b.is_demo, detail: fill(a.moneyBack, { amount: formatRs(p.amount) }), href: `/admin/bookings/${b.code}#money`, button: a.markSent, booking: { status: b.status as BookingStatus, returnAt: b.return_at } });
  }
  for (const x of ext ?? []) {
    const b = one(x.bookings);
    if (!b) continue;
    needs.push({ key: x.id, code: b.code, name: one(b.customers)?.full_name ?? "", demo: b.is_demo, detail: fill(a.extension, { when: formatDayTime(new Date(x.new_return_at)) }), href: `/admin/bookings/${b.code}#extension`, button: a.decide, booking: { status: b.status as BookingStatus, returnAt: b.return_at } });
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
    needs.push({ key: `wa-${code}`, code, name: g.name, demo: g.demo, detail: `${a.whatsapp}: ${g.labels.join(" · ")}`, href: `/admin/bookings/${code}`, button: a.sendWhatsapp, booking: g.booking });
  }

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

  // Shared gear is kept at the main place: say where each booking's gear must go, and bring it home after.
  const elsewhere = (r: Row) => settings.sharedStock && one(r.locations)?.slug !== MAIN_PLACE;
  const takeTo = (r: Row) => (elsewhere(r) ? fill(a.takeTo, { place: one(r.locations)?.name ?? "", time: formatTime(new Date(r.pickup_at)) }) : undefined);
  const main = settings.sharedStock ? (await getPlaces()).find((p) => p.slug === MAIN_PLACE)?.name : undefined;

  const inDay = (iso: string, from: Date, to: Date) => new Date(iso) >= from && new Date(iso) < to;
  const pickups: Line[] = rows
    .filter((r) => r.status === "confirmed" && inDay(r.pickup_at, startToday, startTomorrow))
    .map((r) => ({ key: r.code, code: r.code, name: who(r), demo: r.is_demo, place: one(r.locations)?.name, detail: `${formatTime(new Date(r.pickup_at))} · ${gear(r).join(", ")}`, href: `/admin/bookings/${r.code}/pickup`, button: a.startPickup, packed: packed(r), move: takeTo(r) }));
  const returns: Line[] = rows
    .filter((r) => r.status === "picked_up" && inDay(r.return_at, startToday, startTomorrow) && new Date(r.return_at).getTime() + graceMs >= now.getTime())
    .map((r) => ({ key: r.code, code: r.code, name: who(r), demo: r.is_demo, place: one(r.locations)?.name, detail: `${formatTime(new Date(r.return_at))} · ${gear(r).join(", ")}`, href: `/admin/bookings/${r.code}/return`, button: a.startReturn, move: main && elsewhere(r) ? fill(a.bringBack, { place: main }) : undefined }));
  const prepare: Line[] = rows
    .filter((r) => r.status === "confirmed" && inDay(r.pickup_at, startTomorrow, startDayAfter))
    .map((r) => ({ key: r.code, code: r.code, name: who(r), demo: r.is_demo, place: one(r.locations)?.name, detail: fill(a.at, { time: formatTime(new Date(r.pickup_at)) }), items: gear(r, true), href: "/admin/scan?mode=prepare", button: a.scanToPack, packed: packed(r), move: takeTo(r) }));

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
            <ul className="divide-y divide-line rounded-card border border-line bg-surface">
              {s.lines.map((l) => (
                // Phones: name and button, then the status with the details beside it. Wider: two lines, with the status and button centred on the row.
                <li key={l.key} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-y-0.5">
                  <Link href={`/admin/bookings/${l.code}`} className="col-span-2 flex min-w-0 flex-col gap-x-2 gap-y-0.5 sm:col-span-1 sm:flex-row sm:flex-wrap sm:items-center">
                    <span className="font-semibold break-words">{l.name}</span>
                    <span className="flex flex-wrap items-center gap-x-2 text-sm">
                      <span className="tracking-wide whitespace-nowrap text-muted">{l.code}</span>
                      {l.place && <span className="rounded bg-off-white px-1.5 text-xs font-semibold">{l.place}</span>}
                      {l.demo && <span className="rounded bg-off-white px-1.5 text-xs font-semibold text-muted">DEMO</span>}
                    </span>
                  </Link>
                  {l.booking && (
                    <BookingStatusLabel {...l.booking} graceHours={settings.graceHours} now={now} className="row-start-2 self-start whitespace-nowrap sm:col-start-2 sm:self-center sm:row-span-2 sm:row-start-1 sm:justify-self-end" />
                  )}
                  <ButtonLink href={l.href} variant="secondary" className="col-start-3 row-start-1 whitespace-nowrap sm:col-start-3 sm:row-span-2">
                    {l.button}
                  </ButtonLink>
                  <Link href={`/admin/bookings/${l.code}`} tabIndex={-1} className={cn("row-start-2 flex min-w-0 flex-col gap-0.5 sm:col-span-1 sm:col-start-1", l.booking ? "col-span-2 col-start-2" : "col-span-3")}>
                    {l.tone === "danger" ? (
                      <StatusLabel tone="danger" className="self-start">
                        {l.detail}
                      </StatusLabel>
                    ) : (
                      <span className="text-sm text-muted tabular">{l.detail}</span>
                    )}
                    {l.move && (
                      <span className="flex items-center gap-1.5 text-sm font-semibold tabular">
                        <Truck aria-hidden className="size-4 shrink-0" />
                        {l.move}
                      </span>
                    )}
                    {l.packed && (
                      <StatusLabel tone={l.packed.n === l.packed.total ? "success" : "neutral"} className="self-start">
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
                  </Link>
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
