import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { one } from "@/lib/cn";
import { colomboDateKey, colomboDateTime, formatDayTime, formatRs, formatTime } from "@/lib/format";
import { addDays } from "@/lib/dates";
import { gearNames } from "@/lib/gear-names";
import { lateBy } from "@/lib/late";
import { getMessages } from "@/i18n";
import { stillNeeded, waCleanBody, waGuard, waLink, WA_FREE_AGAIN_HOURS } from "@/lib/messages/whatsapp";
import { TitleRow } from "@/components/admin/TitleRow";
import { FreeAgainQueue } from "@/components/admin/FreeAgainQueue";
import { emailCatalogue } from "@/lib/messages/catalogue";
import { fill } from "@/i18n/fill";
import { NOT_COLLECTED } from "@/lib/booking/lost-gear";
import { getBookingSettings } from "@/lib/booking/quote";
import { JobList, type Job } from "@/components/admin/JobList";
import { STATUS_LOOK, statusKind } from "@/lib/booking/status-look";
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

/** What comes first under "Needs you". */
const URGENT = { overdue: 0, request: 1, missed: 2, back: 3, refund: 4 };

function gear(r: Pick<Row, "booking_items">, withSerial = false): string[] {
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
  const [{ data: lost }, { data: late }, { data: active }, { data: owed }, { data: ext }, { data: blocked }] = await Promise.all([
    // Gear reported lost that is still on a booking nobody has collected.
    db.from("booking_items").select(`products (name), units!inner (short_code, lost_at), bookings!inner (${sel})`).not("units.lost_at", "is", null).in("bookings.status", NOT_COLLECTED),
    // Slips that came after the booking had ended.
    db.from("payments").select(`id, bookings!inner (${sel})`).eq("status", "pending").eq("kind", "advance").in("bookings.status", ["expired", "cancelled"]).order("created_at"),
    db.from("bookings").select(sel).in("status", ["awaiting_review", "payment_review", "confirmed", "picked_up"]).lt("pickup_at", startDayAfter.toISOString()).order("pickup_at").limit(300),
    db.from("payments").select("id, amount, kind, bookings (code, is_demo, locations (name), customers (full_name, phone), booking_items (id, unit_id, products (name), units (serial_number)))").eq("status", "pending").in("kind", ["refund", "deposit_out"]).order("created_at"),
    db.from("extension_requests").select("id, new_return_at, bookings (code, is_demo, locations (name), customers (full_name, phone), booking_items (id, unit_id, products (name), units (serial_number)))").eq("status", "pending").order("created_at"),
    db.rpc("extend_overdue"),
  ]);
  // Review and slip checks have no date limit: load them separately so none is missed.
  const { data: waiting } = await db.from("bookings").select(sel).in("status", ["awaiting_review", "payment_review"]).gte("pickup_at", startDayAfter.toISOString()).order("pickup_at").limit(100);
  const { data: toCheck } = await db.from("bookings").select(sel).eq("status", "returned").order("return_at").limit(100);
  const rows = [...((active ?? []) as Row[]), ...((waiting ?? []) as Row[]), ...((toCheck ?? []) as Row[])];
  const nextAffected = new Map((((blocked ?? []) as { booking_code: string; blocked_by: string }[])).map((x) => [x.booking_code, x.blocked_by]));

  /** A job waiting on staff is amber; only gear that is late is red (the shared status colours). */
  const todo = (text: string) => ({ ...STATUS_LOOK.waiting, text });
  const common = (r: Pick<Row, "code" | "is_demo" | "locations" | "customers" | "booking_items">) => ({
    key: r.code,
    code: r.code,
    name: one(r.customers)?.full_name ?? "",
    demo: r.is_demo,
    place: one(r.locations)?.name,
    about: gearNames(gear(r), r.is_demo).join(", "),
    href: `/admin/bookings/${r.code}`,
  });

  // One row per booking: its most urgent job gives the tag and the button, the others are listed under it.
  const byCode = new Map<string, { rank: number; job: Job }>();
  const need = (rank: number, job: Job) => {
    const had = byCode.get(job.code);
    if (!had) return void byCode.set(job.code, { rank, job });
    const [first, second] = rank < had.rank ? [job, had.job] : [had.job, job];
    byCode.set(job.code, {
      rank: Math.min(rank, had.rank),
      job: { ...second, ...first, also: [...(first.also ?? []), [second.tag?.text, second.when].filter(Boolean).join(" · "), ...(second.also ?? [])] },
    });
  };
  for (const r of rows) {
    const pickupAt = formatDayTime(new Date(r.pickup_at));
    const returnAt = formatDayTime(new Date(r.return_at));
    const phone = one(r.customers)?.phone;
    if (r.status === "awaiting_review" && me.role === "owner") need(URGENT.request, { ...common(r), tag: todo(a.newRequest), when: fill(a.forPickup, { when: pickupAt }), button: a.open });
    if (r.status === "payment_review") need(URGENT.request, { ...common(r), tag: todo(a.checkSlip), when: fill(a.forPickup, { when: pickupAt }), button: a.open });
    if (r.status === "returned") need(URGENT.back, { ...common(r), tag: { ...STATUS_LOOK.back, text: a.backToCheck }, when: fill(a.wasDue, { when: returnAt }), href: `/admin/bookings/${r.code}/return`, button: a.checkGear });
    if (r.status === "picked_up" && new Date(r.return_at).getTime() + graceMs < now.getTime()) {
      const clash = nextAffected.get(r.code);
      need(URGENT.overdue, {
        ...common(r),
        tag: { ...STATUS_LOOK.overdue, text: t.bookings.overdue },
        late: lateBy(new Date(r.return_at), now, a.late),
        when: fill(a.wasDue, { when: returnAt }),
        phone,
        warn: clash ? fill(a.nextAffected, { code: clash }) : undefined,
        href: `/admin/bookings/${r.code}/return`,
        button: a.startReturn,
      });
    }
    if (statusKind({ status: r.status as BookingStatus, pickupAt: r.pickup_at, returnAt: r.return_at }, settings.graceHours, now) === "missed") need(URGENT.missed, { ...common(r), tag: { ...STATUS_LOOK.missed, text: t.bookings.missed }, late: lateBy(new Date(r.pickup_at), now, a.late), when: fill(a.forPickup, { when: pickupAt }), phone, button: a.open });
  }
  const lostOn = new Map<string, { b: Row; units: string[] }>();
  for (const i of lost ?? []) {
    const b = one(i.bookings) as unknown as Row | null;
    if (!b) continue;
    const had = lostOn.get(b.code) ?? { b, units: [] };
    had.units.push(`${one(i.products)?.name} ${one(i.units)?.short_code}`);
    lostOn.set(b.code, had);
  }
  for (const { b, units } of lostOn.values())
    need(URGENT.request, { ...common(b), tag: todo(a.lostGear), when: fill(a.forPickup, { when: formatDayTime(new Date(b.pickup_at)) }), phone: one(b.customers)?.phone, warn: fill(a.lostGearHelp, { list: units.join(", ") }), button: a.open });
  for (const p of late ?? []) {
    const b = one(p.bookings) as Row | null;
    if (b) need(URGENT.request, { ...common(b), tag: todo(a.checkSlip), when: fill(a.forPickup, { when: formatDayTime(new Date(b.pickup_at)) }), button: a.open });
  }
  for (const p of owed ?? []) {
    const b = one(p.bookings);
    if (b) need(URGENT.refund, { ...common(b), tag: todo(a.moneyBack), when: formatRs(p.amount), href: `/admin/bookings/${b.code}#money`, button: a.markSent });
  }
  for (const x of ext ?? []) {
    const b = one(x.bookings);
    if (b) need(URGENT.request, { ...common(b), tag: todo(a.moreTime), when: fill(a.until, { when: formatDayTime(new Date(x.new_return_at)) }), href: `/admin/bookings/${b.code}#extension`, button: a.decide });
  }
  const needs = [...byCode.values()].sort((p, q) => p.rank - q.rank).map((n) => n.job);

  // One-tap WhatsApp messages waiting to be sent, in their own list so they never bury the gear jobs (still needed for the booking's current step).
  const { data: waTodo } = await db
    .from("message_log")
    .select("id, template, bookings (code, status, pickup_at, return_at, is_demo, locations (name), customers (full_name))")
    .eq("channel", "whatsapp")
    .in("status", ["queued", "opened"])
    .order("created_at")
    .limit(100);
  const labels = Object.fromEntries(emailCatalogue().map((c) => [c.id, c.label]));
  const messages = new Map<string, Job & { labels: string[] }>();
  for (const m of waTodo ?? []) {
    const b = one(m.bookings);
    if (m.template === "free_again" && !b) continue; // listed on its own below
    if (!b || !stillNeeded(m.template, b.status)) continue;
    const kind = statusKind({ status: b.status as BookingStatus, pickupAt: b.pickup_at, returnAt: b.return_at }, settings.graceHours, now);
    const g: Job & { labels: string[] } = messages.get(b.code) ?? {
      key: b.code,
      code: b.code,
      name: one(b.customers)?.full_name ?? "",
      demo: Boolean(b.is_demo),
      place: one(b.locations)?.name,
      when: fill(a.forPickup, { when: formatDayTime(new Date(b.pickup_at)) }),
      tag: { ...STATUS_LOOK[kind], text: kind === "overdue" ? t.bookings.overdue : kind === "missed" ? t.bookings.missed : t.bookings.status[b.status as BookingStatus] },
      labels: [],
      href: `/admin/bookings/${b.code}#whatsapp`,
      button: a.sendWhatsapp,
      whatsapp: true,
    };
    g.labels.push(labels[m.template] ?? m.template);
    messages.set(b.code, { ...g, about: fill(a.toSend, { messages: g.labels.join(" · ") }) });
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

  const inDay = (iso: string, from: Date, to: Date) => new Date(iso) >= from && new Date(iso) < to;
  const pickups: Job[] = rows
    .filter((r) => r.status === "confirmed" && inDay(r.pickup_at, startToday, startTomorrow))
    .map((r) => ({ ...common(r), when: formatTime(new Date(r.pickup_at)), href: `/admin/bookings/${r.code}/pickup`, button: a.startPickup, packed: packed(r) }));
  const returns: Job[] = rows
    .filter((r) => r.status === "picked_up" && inDay(r.return_at, startToday, startTomorrow) && new Date(r.return_at).getTime() + graceMs >= now.getTime())
    .map((r) => ({ ...common(r), when: formatTime(new Date(r.return_at)), href: `/admin/bookings/${r.code}/return`, button: a.startReturn }));
  const prepare: Job[] = rows
    .filter((r) => r.status === "confirmed" && inDay(r.pickup_at, startTomorrow, startDayAfter))
    .map((r) => ({ ...common(r), about: undefined, when: formatTime(new Date(r.pickup_at)), items: gearNames(gear(r, true), r.is_demo), href: "/admin/scan?mode=prepare", button: a.scanToPack, packed: packed(r) }));

  const sections: { title: string; jobs: Job[]; empty: string }[] = [
    { title: a.needsYou, jobs: needs, empty: a.nothing },
    { title: a.pickups, jobs: pickups, empty: a.none },
    { title: a.returns, jobs: returns, empty: a.none },
    { title: a.prepare, jobs: prepare, empty: a.none },
    { title: a.messages, jobs: [...messages.values()], empty: a.none },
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
      <TitleRow title={a.title} />
      {sections.map((s) => (
        // An empty section is one short line, so the ones with work in them stay high on the screen.
        <section key={s.title} className={s.jobs.length ? "flex flex-col gap-2" : "flex flex-wrap items-baseline gap-x-3"}>
          <h2 className={s.jobs.length ? "text-xl font-bold" : "font-semibold"}>
            {s.title} {s.jobs.length > 0 && <span className="text-muted">({s.jobs.length})</span>}
          </h2>
          {s.jobs.length === 0 ? <p className="text-muted">{s.empty}</p> : <JobList jobs={s.jobs} />}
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
