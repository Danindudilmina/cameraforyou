import type { Metadata } from "next";
import Link from "next/link";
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
  customers: { full_name: string } | { full_name: string }[] | null;
  booking_items: Item[] | null;
};

type Line = { key: string; code: string; name: string; detail: string; warn?: string; tone?: "danger" | "info"; href: string; button: string; demo: boolean; items?: string[]; packed?: { n: number; total: number }; place?: string };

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

  const sel = "id, code, status, pickup_at, return_at, is_demo, locations (name), customers (full_name), booking_items (id, unit_id, products (name), units (serial_number))";
  const [{ data: active }, { data: owed }, { data: ext }, { data: blocked }] = await Promise.all([
    db.from("bookings").select(sel).in("status", ["awaiting_review", "payment_review", "confirmed", "picked_up"]).lt("pickup_at", startDayAfter.toISOString()).order("pickup_at").limit(300),
    db.from("payments").select("id, amount, kind, bookings (code, is_demo, customers (full_name))").eq("status", "pending").in("kind", ["refund", "deposit_out"]).order("created_at"),
    db.from("extension_requests").select("id, new_return_at, bookings (code, is_demo, customers (full_name))").eq("status", "pending").order("created_at"),
    db.rpc("extend_overdue"),
  ]);
  // Review and slip checks have no date limit: load them separately so none is missed.
  const { data: waiting } = await db.from("bookings").select(sel).in("status", ["awaiting_review", "payment_review"]).gte("pickup_at", startDayAfter.toISOString()).order("pickup_at").limit(100);
  // Booked on slip upload (owner, 20 Dec 2026): the slip still needs checking before pickup.
  const { data: slipRows } = await db.from("payments").select(`bookings (${sel})`).eq("status", "pending").eq("kind", "advance").not("slip_path", "is", null).limit(100);
  const slipsToCheck = (slipRows ?? []).map((p) => one(p.bookings as unknown as Row | Row[] | null)).filter((r): r is Row => Boolean(r) && r!.status === "confirmed");
  const rows = [...((active ?? []) as Row[]), ...((waiting ?? []) as Row[])];
  const nextAffected = new Map((((blocked ?? []) as { booking_code: string; blocked_by: string }[])).map((x) => [x.booking_code, x.blocked_by]));
  const who = (r: { customers: Row["customers"] }) => one(r.customers)?.full_name ?? "";

  const needs: Line[] = [];
  for (const r of slipsToCheck) {
    needs.push({ key: `${r.code}-slip`, code: r.code, name: who(r), demo: r.is_demo, href: `/admin/bookings/${r.code}`, place: one(r.locations)?.name, detail: `${formatDayTime(new Date(r.pickup_at))} · ${gear(r).join(", ")}`, button: a.checkSlip, tone: "info" });
  }
  for (const r of rows) {
    const base = { key: r.code, code: r.code, name: who(r), demo: r.is_demo, href: `/admin/bookings/${r.code}`, place: one(r.locations)?.name };
    if (r.status === "awaiting_review" && me.role === "owner") needs.push({ ...base, detail: `${formatDayTime(new Date(r.pickup_at))} · ${gear(r).join(", ")}`, href: base.href, button: a.checkId, tone: "info" });
    if (r.status === "payment_review") needs.push({ ...base, detail: `${formatDayTime(new Date(r.pickup_at))} · ${gear(r).join(", ")}`, button: a.checkSlip, tone: "info" });
    if (r.status === "picked_up" && new Date(r.return_at).getTime() + graceMs < now.getTime()) {
      const clash = nextAffected.get(r.code);
      needs.push({
        ...base,
        detail: fill(a.overdue, { when: formatDayTime(new Date(r.return_at)) }),
        warn: clash ? fill(a.nextAffected, { code: clash }) : undefined,
        tone: "danger",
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
    needs.push({ key: p.id, code: b.code, name: one(b.customers)?.full_name ?? "", demo: b.is_demo, detail: fill(a.moneyBack, { amount: formatRs(p.amount) }), href: `/admin/bookings/${b.code}#money`, button: a.markSent, tone: "info" });
  }
  for (const x of ext ?? []) {
    const b = one(x.bookings);
    if (!b) continue;
    needs.push({ key: x.id, code: b.code, name: one(b.customers)?.full_name ?? "", demo: b.is_demo, detail: fill(a.extension, { when: formatDayTime(new Date(x.new_return_at)) }), href: `/admin/bookings/${b.code}#extension`, button: a.decide, tone: "info" });
  }

  // One-tap WhatsApp messages waiting to be sent (still needed for the booking's current step).
  const { data: waTodo } = await db
    .from("message_log")
    .select("id, template, bookings (code, status, is_demo, customers (full_name))")
    .eq("channel", "whatsapp")
    .in("status", ["queued", "opened"])
    .order("created_at")
    .limit(100);
  const labels = Object.fromEntries(emailCatalogue().map((c) => [c.id, c.label]));
  const waByBooking = new Map<string, { name: string; demo: boolean; labels: string[] }>();
  for (const m of waTodo ?? []) {
    const b = one(m.bookings);
    if (m.template === "free_again" && !b) continue; // listed on its own below
    if (!b || !stillNeeded(m.template, b.status)) continue;
    const g = waByBooking.get(b.code) ?? { name: one(b.customers)?.full_name ?? "", demo: Boolean(b.is_demo), labels: [] as string[] };
    g.labels.push(labels[m.template] ?? m.template);
    waByBooking.set(b.code, g);
  }
  for (const [code, g] of waByBooking) {
    needs.push({ key: `wa-${code}`, code, name: g.name, demo: g.demo, detail: `${a.whatsapp}: ${g.labels.join(", ")}`, href: `/admin/bookings/${code}`, button: a.sendWhatsapp, tone: "info" });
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
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{a.title}</h1>
      {(freeAgain ?? []).length > 0 && (
        <FreeAgainQueue
          rows={(freeAgain ?? []).map((m) => {
            const body = waCleanBody(m.body ?? "");
            return { id: m.id, phone: m.recipient, body, href: waLink(m.recipient, body), opened: m.status === "opened", blocked: now.getTime() - new Date(m.created_at).getTime() > WA_FREE_AGAIN_HOURS * 3_600_000 ? ("old" as const) : guard.block(m.recipient, { automatic: true }) };
          })}
        />
      )}
      {sections.map((s) => (
        <section key={s.title} className="flex flex-col gap-2">
          <h2 className="text-xl font-bold">
            {s.title} {s.lines.length > 0 && <span className="text-muted">({s.lines.length})</span>}
          </h2>
          {s.lines.length === 0 ? (
            <p className="text-muted">{s.empty}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {s.lines.map((l) => (
                <li key={l.key} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-3 sm:flex-row sm:items-center">
                  <Link href={`/admin/bookings/${l.code}`} className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="font-semibold">
                      {l.name} <span className="font-normal tracking-wide text-muted">{l.code}</span>
                      {l.place && <span className="ml-2 rounded bg-off-white px-1.5 text-xs font-semibold">{l.place}</span>}
                      {l.demo && <span className="ml-2 rounded bg-off-white px-1.5 text-xs font-semibold text-muted">DEMO</span>}
                    </span>
                    {l.tone === "danger" ? (
                      <StatusLabel tone="danger" className="self-start">
                        {l.detail}
                      </StatusLabel>
                    ) : (
                      <span className="text-muted tabular">{l.detail}</span>
                    )}
                    {l.warn && <span className="font-medium text-danger">{l.warn}</span>}
                    {l.packed && (
                      <StatusLabel tone={l.packed.n === l.packed.total ? "success" : "neutral"} className="self-start">
                        {l.packed.n === l.packed.total ? a.packed : fill(a.packedSome, l.packed)}
                      </StatusLabel>
                    )}
                    {l.items && (
                      <ul className="mt-1 text-sm tabular">
                        {l.items.map((i, n) => (
                          <li key={n}>{i}</li>
                        ))}
                      </ul>
                    )}
                  </Link>
                  <ButtonLink href={l.href} variant="secondary" className="w-full sm:w-auto">
                    {l.button}
                  </ButtonLink>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
