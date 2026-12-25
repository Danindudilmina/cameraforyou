"use client";

import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck, Minus, Plus, Search, TriangleAlert, X } from "lucide-react";
import type { GearRow, StaffBookingInput, StaffBookingResult, StaffCustomer, StaffGear } from "@/lib/booking/staff-booking";
import { Button } from "@/components/ui/Button";
import { DateTimeRangeField } from "@/components/ui/DatePickers";
import { SelectField, TextField } from "@/components/ui/Field";
import { LensSpinner } from "@/components/ui/LensSpinner";
import { inputClass } from "@/components/ui/styles";
import { useMessages } from "@/i18n/client";
import { fill, plural } from "@/i18n/fill";
import { normalizePhone } from "@/lib/booking/rules";
import { MAX_QTY } from "@/lib/booking/cart";
import { compact, tokens } from "@/lib/catalogue/search";
import { cn } from "@/lib/cn";
import { colomboLocalInput, formatRs } from "@/lib/format";

type Loaded = Extract<StaffGear, { ok: true }>;
/** Rows shown before "Show all", so Customer stays close on a phone. */
const FIRST = 6;

/** "2026-12-25T10:07" -> the next half hour, on the same day where there is one. */
function nextHalfHour(local: string): string {
  const [h, m] = local.slice(11, 16).split(":").map(Number);
  const mins = Math.min(23 * 60 + 30, Math.ceil((h * 60 + m) / 30) * 30);
  return `${local.slice(0, 10)}T${String(Math.floor(mins / 60)).padStart(2, "0")}:${mins % 60 ? "30" : "00"}`;
}

type Props = {
  places: { slug: string; name: string }[];
  load: (dates: string, place: string) => Promise<StaffGear>;
  find: (phone: string) => Promise<StaffCustomer>;
  book: (input: StaffBookingInput) => Promise<StaffBookingResult>;
  /** Another gear for a customer who just handed one back: filled in, staff only choose the gear. */
  start?: { code: string; name: string; phone: string; place: string; from: string; to: string };
};

/**
 * Empty again after each booking (owner, 25 Dec 2026): the app keeps pages in memory, so the last caller's details
 * would still be there. Cleared as the page is left, so nothing flashes. An unfinished booking stays, for
 * staff who look something up during the call.
 */
export function NewBookingForm(props: Props) {
  const [caller, setCaller] = useState(0);
  const booked = useRef(false);
  useLayoutEffect(
    () => () => {
      if (!booked.current) return;
      booked.current = false;
      setCaller((n) => n + 1);
    },
    [],
  );
  return (
    <CallerForm
      key={`${props.start?.code ?? ""}-${caller}`}
      {...props}
      onBooked={() => {
        booked.current = true;
      }}
    />
  );
}

/**
 * Staff book while the customer talks (owner, 25 Dec 2026): dates and place, gear with prices, then the number.
 * The total and Book stay in view: a bar at the bottom on phones, beside the gear on wider screens.
 * Everything shown is checked again on the server when Book is tapped.
 */
function CallerForm({ places, load, find, book, start: begin, onBooked }: Props & { onBooked: () => void }) {
  const t = useMessages();
  const n = t.admin.newBooking;
  const router = useRouter();
  const [when, setWhen] = useState({ from: begin?.from ?? "", to: begin?.to ?? "" });
  const [place, setPlace] = useState(begin?.place ?? places[0]?.slug ?? "");
  const [gear, setGear] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);
  /** Chosen gear by id. The name is kept, so gear not at another place can still be named and removed. */
  const [picked, setPicked] = useState<Record<string, { qty: number; name: string }>>({});
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const [phone, setPhone] = useState(begin?.phone ?? "");
  const [person, setPerson] = useState<StaffCustomer | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<{ text: string; field?: "phone" | "name" } | null>(null);
  /** The server's total, when it differs from the list's (a price changed a moment ago). */
  const [newTotal, setNewTotal] = useState<number | null>(null);
  const [busy, start] = useTransition();
  const loadNo = useRef(0);
  const findNo = useRef(0);

  const loadGear = async (from: string, to: string, slug: string) => {
    setNewTotal(null);
    if (!from || !to) return;
    const no = ++loadNo.current;
    setLoading(true);
    setDateError(null);
    try {
      const r = await load(`${from}~${to}`, slug);
      if (no !== loadNo.current) return; // a newer choice is on its way
      if (r.ok) setGear(r);
      else {
        setGear(null);
        setDateError(n.errors[r.reason]);
      }
    } catch {
      if (no === loadNo.current) {
        setGear(null);
        setDateError(n.errors.load);
      }
    }
    if (no === loadNo.current) setLoading(false);
  };

  const changeWhen = (from: string, to: string) => {
    let next = { from, to };
    if (!when.to && to) {
      // First choice: never a time that has passed, and the same time back, as on the customer site.
      const now = colomboLocalInput(new Date());
      if (from < now && from.slice(0, 10) === now.slice(0, 10)) next.from = nextHalfHour(now);
      if (to.slice(0, 10) !== from.slice(0, 10)) next = { ...next, to: `${to.slice(0, 10)}T${next.from.slice(11)}` };
    }
    setWhen(next);
    setError(null);
    void loadGear(next.from, next.to, place);
  };

  const changePhone = async (value: string) => {
    setPhone(value);
    setPerson(null);
    setError(null);
    const no = ++findNo.current;
    if (!normalizePhone(value)) return;
    try {
      const r = await find(value);
      if (no === findNo.current) setPerson(r);
    } catch {
      // Not looked up: Book checks the number again on the server.
    }
  };

  const begun = useRef(false);
  useEffect(() => {
    if (!begin || begun.current) return;
    begun.current = true;
    void loadGear(begin.from, begin.to, begin.place);
    void changePhone(begin.phone);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for what the page filled in
  }, []);

  const setQty = (row: Pick<GearRow, "id" | "name">, qty: number) => {
    setNewTotal(null);
    setError(null);
    setPicked((p) => {
      const next = { ...p };
      if (qty < 1) delete next[row.id];
      else next[row.id] = { qty, name: row.name };
      return next;
    });
  };

  const rows = gear?.gear ?? [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const chosen = Object.entries(picked).map(([id, p]) => ({ id, ...p, row: byId.get(id) }));
  const short = gear ? chosen.filter((c) => (c.row?.free ?? 0) < c.qty) : [];
  const total = newTotal ?? chosen.reduce((sum, c) => sum + (c.row ? c.row.total * c.qty : 0), 0);
  const known = person?.ok ? person.known : null;
  const isNew = person?.ok === true && !person.known;
  const blocked = known?.flag === "do_not_rent";
  const notice = gear ? (known && !known.isNew ? gear.notice.known : isNew || known ? gear.notice.new : gear.notice.known) : 0;
  const words = tokens(q);
  const found = rows.filter((r) => {
    const text = compact(`${r.name} ${r.words}`);
    return words.every((w) => text.includes(compact(w)));
  });
  const shown = all || words.length ? found : found.slice(0, FIRST);

  const submit = () =>
    start(async () => {
      setError(null);
      if (!when.from || !when.to || !gear) return setError({ text: dateError ?? n.datesFirst });
      if (!chosen.length) return setError({ text: n.errors.empty });
      if (short.length) return setError({ text: `${short[0].name}: ${n.notFree.toLowerCase()}.` });
      if (!normalizePhone(phone)) return setError({ text: n.errors.phone, field: "phone" });
      if (isNew && name.trim().length < 3) return setError({ text: n.errors.name, field: "name" });
      let r: StaffBookingResult;
      try {
        r = await book({ dates: `${when.from}~${when.to}`, place, items: chosen.map((c) => ({ id: c.id, qty: c.qty })), phone, name, expected: total });
      } catch {
        return setError({ text: n.errors.generic });
      }
      // Replaces the form: back must not reopen a booking that is already made.
      if (r.ok) {
        onBooked();
        return router.replace(`/admin/bookings/${r.code}?done=${r.waiting ? "asked" : "booked"}`);
      }
      if (r.reason === "price") {
        setNewTotal(r.total);
        return setError({ text: fill(n.errors.price, { total: formatRs(r.total) }) });
      }
      if (r.reason === "unavailable") {
        await loadGear(when.from, when.to, place);
        return setError({ text: fill(n.errors.unavailable, { name: r.item ?? n.errors.gear }) });
      }
      if (r.reason === "blocked") return setError({ text: n.blocked });
      if (r.reason === "name" && !isNew) setPerson({ ok: true, known: null });
      setError({ text: n.errors[r.reason], field: r.reason === "phone" || r.reason === "name" ? r.reason : undefined });
    });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 pb-32 md:grid-cols-[minmax(0,1fr)_340px] md:gap-6 md:pb-0">
      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
        {begin && <p className="rounded-card border border-line bg-surface p-3">{fill(n.instead, { name: begin.name, code: begin.code })}</p>}
        <section aria-labelledby="nb-when" className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
          <h2 id="nb-when" className="font-semibold">{n.when}</h2>
          <div className={cn("grid gap-3", places.length > 1 && "sm:grid-cols-[minmax(0,1fr)_200px]")}>
            <DateTimeRangeField label={n.dates} from={when.from} to={when.to} onChange={changeWhen} min={colomboLocalInput(new Date()).slice(0, 10)} fromTimeLabel={n.pickupTime} untilTimeLabel={n.returnTime} />
            {places.length > 1 && (
              <SelectField
                label={n.place}
                value={place}
                onChange={(e) => {
                  const slug = e.currentTarget.value;
                  setPlace(slug);
                  setError(null);
                  void loadGear(when.from, when.to, slug);
                }}
              >
                {places.map((p) => (
                  <option key={p.slug} value={p.slug}>{p.name}</option>
                ))}
              </SelectField>
            )}
          </div>
          {dateError && <Alert text={dateError} />}
        </section>

        <section aria-labelledby="nb-gear" aria-busy={loading} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 id="nb-gear" className="font-semibold">{n.gear}</h2>
            {gear && <p className="text-sm text-muted">{plural(n.days, gear.days)}</p>}
          </div>
          {!gear ? (
            loading ? <LensSpinner size={32} label={t.common.loading} className="self-center text-magenta" /> : <p className="text-muted">{n.datesFirst}</p>
          ) : rows.length === 0 ? (
            <p className="text-muted">{n.noneHere}</p>
          ) : (
            <>
              <label className="relative block">
                <span className="sr-only">{n.search}</span>
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
                <input type="search" enterKeyHint="search" autoComplete="off" value={q} onChange={(e) => setQ(e.currentTarget.value)} placeholder={n.search} className={cn(inputClass, "pl-11")} />
              </label>
              {found.length === 0 && <p className="text-muted">{fill(n.noneFound, { q })}</p>}
              <ul className={cn("divide-y divide-line", loading && "opacity-60")}>
                {shown.map((r) => (
                  <GearLine key={r.id} row={r} qty={picked[r.id]?.qty ?? 0} onQty={(qty) => setQty(r, qty)} />
                ))}
              </ul>
              {shown.length < found.length && (
                <Button variant="secondary" onClick={() => setAll(true)}>
                  {fill(n.showAll, { n: found.length })}
                </Button>
              )}
            </>
          )}
        </section>
      </div>

      <div className="flex min-w-0 flex-col gap-4 md:sticky md:top-30">
        <section aria-labelledby="nb-chosen" className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
          <h2 id="nb-chosen" className="font-semibold">{n.chosen}</h2>
          {chosen.length === 0 ? (
            <p className="text-muted">{n.nothing}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {chosen.map((c) => {
                const isShort = gear && (c.row?.free ?? 0) < c.qty;
                return (
                  <li key={c.id} className="flex items-center gap-2">
                    <span className="flex min-w-0 flex-1 flex-col py-2">
                      <span className="break-words">{c.qty > 1 ? `${c.name} × ${c.qty}` : c.name}</span>
                      {isShort && <span className="text-sm font-medium text-danger">{c.row?.free ? fill(n.onlyFree, { n: c.row.free }) : n.notFree}</span>}
                    </span>
                    {c.row && !isShort && <span className="tabular">{formatRs(c.row.total * c.qty)}</span>}
                    <button type="button" aria-label={fill(n.remove, { name: c.name })} onClick={() => setQty(c, 0)} className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-card hover:bg-hover">
                      <X aria-hidden className="size-5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="nb-customer" className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
          <h2 id="nb-customer" className="font-semibold">{n.customer}</h2>
          <TextField label={n.phone} type="tel" inputMode="tel" autoComplete="off" maxLength={30} value={phone} onChange={(e) => void changePhone(e.currentTarget.value)} error={error?.field === "phone" ? error.text : undefined} />
          <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
            {known && !blocked && (
              <p className="flex items-start gap-2">
                <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold break-words">{known.name}</span>
                  <span className="text-sm text-muted">{n.known}</span>
                </span>
              </p>
            )}
            {blocked && <Alert text={n.blocked} />}
            {known?.flag === "needs_approval" && <Warn text={n.approve} />}
          </div>
          {isNew && <TextField label={n.name} hint={n.nameHint} autoComplete="off" maxLength={100} value={name} onChange={(e) => setName(e.currentTarget.value)} error={error?.field === "name" ? error.text : undefined} />}
        </section>

        {gear && gear.hoursAhead < notice && <Warn text={gear.hoursAhead < 1 ? n.soon : fill(n.short, { n: Math.ceil(gear.hoursAhead + 0.01) })} />}

        <div className="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2 border-t border-line bg-surface px-4 pt-2 pb-[max(8px,var(--safe-bottom))] md:static md:rounded-card md:border md:p-4">
          {error && !error.field && <Alert text={error.text} />}
          <div className="flex items-center gap-4 md:flex-col md:items-stretch md:gap-3">
            <p className="flex min-w-0 flex-col md:flex-row md:items-baseline md:justify-between">
              <span className="text-sm text-muted">{chosen.length ? n.atPickup : n.total}</span>
              <span aria-live="polite" className="text-xl font-bold whitespace-nowrap tabular">{formatRs(total)}</span>
            </p>
            <Button size="lg" className="flex-1 md:w-full" loading={busy} disabled={blocked || loading} onClick={submit}>
              {n.book}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function GearLine({ row, qty, onQty }: { row: GearRow; qty: number; onQty: (qty: number) => void }) {
  const n = useMessages().admin.newBooking;
  const free = row.free > 0;
  const step = "flex size-11 items-center justify-center rounded-card border border-line hover:bg-hover disabled:opacity-40";
  return (
    <li className="flex items-center gap-3 py-2">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn("font-medium break-words", !free && "text-muted")}>{row.name}</span>
        <span className="text-sm text-muted tabular">
          {free ? `${formatRs(row.total)} · ${fill(n.free, { n: row.free })}` : row.nextFree ? fill(n.freeFrom, { when: row.nextFree }) : n.booked}
        </span>
      </span>
      {qty > 0 ? (
        <span className="flex shrink-0 items-center">
          <button type="button" aria-label={fill(n.less, { name: row.name })} onClick={() => onQty(qty - 1)} className={step}>
            <Minus aria-hidden className="size-5" />
          </button>
          <span aria-live="polite" className="w-9 text-center font-semibold tabular">{qty}</span>
          <button type="button" aria-label={fill(n.more, { name: row.name })} disabled={qty >= Math.min(row.free, MAX_QTY)} onClick={() => onQty(qty + 1)} className={step}>
            <Plus aria-hidden className="size-5" />
          </button>
        </span>
      ) : (
        free && (
          <Button variant="secondary" aria-label={fill(n.addItem, { name: row.name })} onClick={() => onQty(1)} className="shrink-0">
            {n.add}
          </Button>
        )
      )}
    </li>
  );
}

function Alert({ text }: { text: string }) {
  return (
    <p role="alert" className="flex items-start gap-2 font-medium text-danger">
      <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
      {text}
    </p>
  );
}

function Warn({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-2 rounded-card bg-warning-tint p-3 font-medium text-warning">
      <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
      {text}
    </p>
  );
}
