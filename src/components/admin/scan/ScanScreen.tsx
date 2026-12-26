"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Checkbox, TextField, inputClass } from "@/components/ui/Field";
import { ReasonField } from "@/components/admin/ReasonField";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { markReady, scanLookup, scanMove, scanPrepare, scanStock, sendToMaintenance, stockSummary } from "@/app/admin/(app)/scan/actions";
import { parseScan } from "@/lib/labels/codes";
import type { ScanReply, StockRow } from "@/lib/scan/service";
import { Scanner } from "./Scanner";
import { ScanSheet, WaitingNote, signal, useScanQueue, type Pending, type Shown } from "./feedback";
import { newId } from "@/lib/new-id";
import { Select } from "@/components/ui/Select";

type Mode = "lookup" | "prepare" | "stock" | "move";

export function ScanScreen({ initialMode, initialCode, canPrepare, places = [] }: { initialMode: Mode; initialCode: string | null; canPrepare: boolean; places?: { id: string; name: string }[] }) {
  const m = useMessages().admin.scan;
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [sound, setSound] = useState(true);
  const [shown, setShown] = useState<Shown | null>(null);
  const [reply, setReply] = useState<ScanReply | null>(null);
  const [lost, setLost] = useState<ScanReply | null>(null);
  const [list, setList] = useState<{ key: string; tone: Shown["tone"]; title: string }[]>([]);
  const [session, setSession] = useState<string>(() => (typeof crypto !== "undefined" ? newId() : ""));
  const [stock, setStock] = useState<Awaited<ReturnType<typeof stockSummary>>>(null);
  const [busy, setBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [moveTo, setMoveTo] = useState("");
  const soundRef = useRef(sound);
  useEffect(() => {
    soundRef.current = sound;
  });

  const send = (p: Pending) => {
    const input = { clientId: p.clientId, raw: p.raw, method: p.method, scannedAt: p.scannedAt };
    if (mode === "prepare") return scanPrepare(input);
    if (mode === "stock") return scanStock(session, input);
    if (mode === "move") return scanMove(moveTo, input);
    return scanLookup(input);
  };

  const show = (r: ScanReply, key: string) => {
    signal(r.tone, soundRef.current);
    setShown({ tone: r.tone, title: r.title, detail: r.detail, key });
    setReply(r);
    if (r.result === "lost") setLost(r);
    if (mode !== "lookup") setList((l) => [{ key, tone: r.tone, title: r.title }, ...l].slice(0, 100));
  };

  // The booking page opens by itself. Not for scans sent late, after a lost connection:
  // by then staff may be in the middle of something else.
  const go = (r: ScanReply, key: string, replace = false) => {
    if (mode !== "lookup" || !r.open) return show(r, key);
    signal(r.tone, soundRef.current);
    setReply(null);
    setShown({ tone: r.tone, title: r.title, detail: m.opening, key });
    if (replace) router.replace(r.open);
    else router.push(r.open);
  };
  // This screen is kept in memory: coming back to it must find the camera ready, not the last result.
  useLayoutEffect(
    () => () => {
      setShown(null);
      setReply(null);
    },
    [],
  );

  const queue = useScanQueue(`cfy_scan_${mode}`, send, (r, p) => show(r, p.clientId));

  const onCode = async (raw: string, method: "camera" | "typed", fromAddress = false) => {
    const key = newId();
    // A customer's booking QR says which booking it is: open it now, and let the scan be saved meanwhile.
    const target = method === "camera" && !fromAddress && mode === "lookup" && canPrepare && navigator.onLine ? parseScan(raw) : null;
    if (target?.kind === "booking") {
      void queue.submit(raw, method);
      return go({ tone: "good", result: "booking", title: fill(m.bookingFound, { code: target.code }), open: `/admin/bookings/${target.code}` }, key);
    }
    const r = await queue.submit(raw, method);
    if (!r) {
      signal("waiting", soundRef.current);
      setShown({ tone: "waiting", title: m.waiting, detail: raw, key });
      return;
    }
    go(r, key, fromAddress);
  };

  // Opened from a label (/q/<code>) by a signed-in staff member: check that code at once.
  const started = useRef(false);
  useEffect(() => {
    if (initialCode && !started.current) {
      started.current = true;
      void onCode(initialCode, "camera", true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the code in the address
  }, [initialCode]);

  const switchMode = (next: Mode) => {
    setMode(next);
    setShown(null);
    setReply(null);
    setList([]);
    setStock(null);
    if (next === "stock") setSession(newId());
    router.replace(next === "lookup" ? "/admin/scan" : `/admin/scan?mode=${next}`, { scroll: false });
  };

  const showStock = async () => {
    setBusy(true);
    try {
      setStock(await stockSummary(session));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <h1 className="text-2xl font-bold md:text-3xl">{m.title}</h1>

      <div role="tablist" aria-label={m.title} className="grid grid-cols-2 gap-1 rounded-card border border-line bg-off-white p-1 sm:grid-cols-4">
        {(["lookup", "prepare", "stock", "move"] as const)
          .filter((x) => (x !== "prepare" && x !== "move") || canPrepare)
          .map((x) => (
            <button
              key={x}
              role="tab"
              aria-selected={mode === x}
              onClick={() => switchMode(x)}
              className={cn("min-h-11 rounded-[6px] px-2 font-semibold", mode === x ? "bg-surface text-ink shadow-[0_0_0_1px_var(--color-line)]" : "text-muted")}
            >
              {m.modes[x]}
            </button>
          ))}
      </div>
      <p className="text-muted">{m.modeHelp[mode]}</p>
      {mode === "move" && (
        <label className="flex flex-col gap-1.5">
          <span className="font-medium">{m.moveTo}</span>
          <Select className={inputClass} value={moveTo} onChange={(e) => setMoveTo(e.currentTarget.value)}>
            <option value="">{m.movePickPlace}</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </label>
      )}

      <Scanner onCode={onCode} paused={Boolean(lost) || (Boolean(shown) && (mode === "lookup" || shown?.tone !== "good"))} />
      <WaitingNote n={queue.pending} />
      <Checkbox label={m.sound} checked={sound} onChange={(e) => setSound(e.currentTarget.checked)} />

      <ScanSheet shown={lost ? null : shown} onClose={() => setShown(null)} autoClose={mode !== "lookup"} formOpen={formOpen}>
        {mode === "lookup" && reply && <LookupActions r={reply} onForm={setFormOpen} onDone={(text) => setShown({ tone: "good", title: text, key: newId() })} />}
      </ScanSheet>

      {mode === "stock" && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void showStock()} loading={busy} loadingLabel={m.stockShow}>
              {m.stockShow}
            </Button>
            <Button variant="ghost" onClick={() => switchMode("stock")}>
              {m.stockNew}
            </Button>
          </div>
          {stock && (
            <div className="flex flex-col gap-4">
              <StockList title={m.stockMissing} rows={stock.missing} tone="danger" />
              <StockList title={m.stockUnexpected} rows={stock.unexpected} tone="danger" />
              <StockList title={m.stockFound} rows={stock.found} tone="success" />
            </div>
          )}
        </section>
      )}

      {mode !== "lookup" && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-bold">{m.scanned}</h2>
          {list.length ? (
            <ul className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
              {list.map((x) => (
                <li key={x.key} className={cn("px-3 py-2", x.tone === "bad" && "text-danger")}>
                  {x.title}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">{m.nothingYet}</p>
          )}
        </section>
      )}

      {lost && (
        // Full-screen warning: a unit reported lost or stolen.
        <div role="alertdialog" aria-modal="true" aria-labelledby="lost-title" className="fixed inset-0 z-50 flex flex-col justify-center gap-4 bg-danger p-6 pt-[max(24px,env(safe-area-inset-top))] pb-[max(24px,var(--safe-bottom))] text-white">
          <CircleAlert aria-hidden className="size-16" />
          <h2 id="lost-title" className="text-2xl font-bold md:text-3xl">
            {lost.title}
          </h2>
          {lost.unit && <p className="text-xl">{lost.unit.name}</p>}
          {lost.lost && <p>{fill(m.lostSince, { since: lost.lost.since })}</p>}
          {lost.lost?.reason && <p>{fill(m.lostReason, { reason: lost.lost.reason })}</p>}
          <p className="text-lg font-semibold">{lost.detail}</p>
          <Button variant="on-dark" size="lg" onClick={() => setLost(null)}>
            {m.dismiss}
          </Button>
        </div>
      )}
    </div>
  );
}

function StockList({ title, rows, tone }: { title: string; rows: StockRow[]; tone: "danger" | "success" }) {
  const m = useMessages().admin.scan;
  return (
    <section className="flex flex-col gap-1">
      <h3 className={cn("font-semibold", tone === "danger" && rows.length > 0 && "text-danger")}>
        {title} ({rows.length})
      </h3>
      {rows.length ? (
        <ul className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
          {rows.map((r) => (
            <li key={r.id} className="px-3 py-2">
              <span className="font-semibold tabular">{r.shortCode}</span> {r.name}
              {r.why && <span className="text-danger"> · {r.why}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">{m.stockNone}</p>
      )}
    </section>
  );
}

/** What a look-up scan offers next (docs/addon-qr-whatsapp.md, "What a scan offers"). */
function LookupActions({ r, onForm, onDone }: { r: ScanReply; onForm: (open: boolean) => void; onDone: (text: string) => void }) {
  const { scan: m, reasons } = useMessages().admin;
  const [form, setForm] = useState<"maint" | "ready" | null>(null);
  useEffect(() => {
    onForm(form !== null);
    return () => onForm(false);
  }, [form, onForm]);
  const [reason, setReason] = useState("");
  const [days, setDays] = useState("3");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (r.bookingCode && !r.unit) return <ButtonLink href={`/admin/bookings/${r.bookingCode}`} variant="secondary">{m.openBooking}</ButtonLink>;
  const n = r.next;
  if (!n || !r.unit || n.kind === "lost") return null;
  const unitLink = (
    <Link href={`/admin/units/${r.unit.id}`} className="flex min-h-11 items-center font-medium text-ink underline underline-offset-4">
      {m.unitDetails}
    </Link>
  );
  const run = async (fn: () => Promise<{ ok: true; message: string } | { ok: false; error: string }>) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fn();
      if (res.ok) {
        setForm(null);
        onDone(res.message);
      } else setError(res.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 text-ink">
      {n.kind === "pickup" && (
        <>
          <p>{fill(m.nextPickup, n)}</p>
          <ButtonLink href={`/admin/bookings/${n.code}/pickup?scan=${encodeURIComponent(r.unit.shortCode)}`} variant="secondary">
            {m.openPickup}
          </ButtonLink>
        </>
      )}
      {n.kind === "return" && (
        <>
          <p>
            {fill(m.nextReturn, { code: n.code, customer: n.customer, when: n.when })}
            {n.overdue && <span className="font-semibold text-danger"> · {m.overdue}</span>}
          </p>
          <ButtonLink href={`/admin/bookings/${n.code}/return?scan=${encodeURIComponent(r.unit.shortCode)}`} variant="secondary">
            {m.openReturn}
          </ButtonLink>
        </>
      )}
      {n.kind === "inspect" && (
        <>
          <p>{fill(m.nextInspect, n)}</p>
          <ButtonLink href={`/admin/bookings/${n.code}/return`} variant="secondary">
            {m.openInspect}
          </ButtonLink>
        </>
      )}
      {n.kind === "moving" && <p>{fill(m.nextMoving, n)}</p>}
      {n.kind === "available" && (
        <>
          <p className="font-semibold text-success">{m.available}</p>
          <p>{n.nextBooking ? fill(m.nextBooking, { what: n.nextBooking }) : m.noNext}</p>
          {r.bookHref && (
            <ButtonLink href={r.bookHref} variant="secondary">
              {m.startBooking}
            </ButtonLink>
          )}
          {form === "maint" ? (
            <div className="flex flex-col gap-3">
              <ReasonField label={m.maintReason} reasons={reasons.maintenance} value={reason} onChange={(v) => { setReason(v); setError(null); }} />
              <TextField label={m.maintDays} inputMode="numeric" value={days} onChange={(e) => setDays(e.currentTarget.value.replace(/\D/g, "").slice(0, 2))} />
              <Button loading={busy} onClick={() => void run(() => sendToMaintenance({ unitId: r.unit!.id, reason, days: Number(days || 0) }))}>
                {m.toMaintenance}
              </Button>
            </div>
          ) : (
            <Button variant="secondary" className="self-start" onClick={() => setForm("maint")}>
              {m.toMaintenance}
            </Button>
          )}
        </>
      )}
      {n.kind === "maintenance" && (
        <>
          <p>{fill(m.nextMaintenance, n)}</p>
          {n.reason && <p className="text-muted">{n.reason}</p>}
          {form === "ready" ? (
            <div className="flex flex-col gap-3">
              <ReasonField label={m.readyNote} optional none={reasons.noNote} reasons={reasons.ready} value={reason} onChange={(v) => { setReason(v); setError(null); }} />
              <Button loading={busy} onClick={() => void run(() => markReady(n.reservationId, reason))}>
                {m.markReady}
              </Button>
            </div>
          ) : (
            <Button variant="secondary" className="self-start" onClick={() => setForm("ready")}>
              {m.markReady}
            </Button>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
      {unitLink}
    </div>
  );
}
