"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck, ScanLine, TriangleAlert } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Field";
import { DateTimeField } from "@/components/ui/DatePickers";
import { OfflineNotice } from "@/components/ui/OfflineNotice";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { formatDayTime, formatRs } from "@/lib/format";
import { lateFee, type LateRule } from "@/lib/booking/counter";
import { lateBy } from "@/lib/late";
import { clearState, savedState, saveState } from "@/lib/client/photo-store";
import { finishCheckIn } from "@/app/admin/(app)/bookings/counter-actions";
import { scanForBooking } from "@/app/admin/(app)/scan/actions";
import type { ScanReply } from "@/lib/scan/service";
import { Scanner } from "@/components/admin/scan/Scanner";
import { ReasonField } from "@/components/admin/ReasonField";
import { ScanSheet, WaitingNote, signal, useScanQueue, type Shown } from "@/components/admin/scan/feedback";
import { WizardFrame, useOnline, type Summary } from "./parts";
import { newId } from "@/lib/new-id";

/*
 * Return, step 1 (docs/addon-qr-whatsapp.md, Part B): scan each item back, tick accessories,
 * then Finish return. The customer gets a receipt at once. If anything is missing the booking
 * stays open with the missing items listed. Checking the gear (steps 2 to 6) comes after.
 */

type Item = { id: string; name: string; serial: string | null; shortCode: string | null; unitId: string | null; inBox: string[]; backAt: string | null };

export type CheckInProps = {
  code: string;
  /** When the gear was due, and what the late fee is worked out from. */
  due: { at: string; graceHours: number; lateRule: LateRule; daily: number };
  items: Item[];
  /** Items scanned back during this visit (saved on the server), with the first scan time. */
  scanned: { id: string; at: string }[];
  isOwner: boolean;
  initialScan: string | null;
  /** False while deposits are off for this booking: the later step is then called Payment. */
  hasDeposit: boolean;
  summary: Summary;
};

type State = {
  scanned: Record<string, string>;
  ticks: Record<string, boolean>;
  box: Record<string, boolean>;
  lost: Record<string, { on: boolean; reason: string }>;
  time: { on: boolean; at: string; reason: string };
};

const steps = (hasDeposit: boolean) => ["checkIn", "photos", "charges", hasDeposit ? "deposit" : "payment", "units"];

/** Value for a datetime-local field in Colombo time. */
function localValue(d: Date) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}

export function CheckInWizard(p: CheckInProps) {
  const t = useMessages().admin;
  const c = t.counter;
  const sc = t.scan;
  const router = useRouter();
  const online = useOnline();
  const key = `cfy_checkin_${p.code}`;
  const fromServer = Object.fromEntries(p.scanned.map((x) => [x.id, x.at]));
  const [s, setS] = useState<State>({ scanned: fromServer, ticks: {}, box: {}, lost: {}, time: { on: false, at: "", reason: "" } });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    const saved = savedState<State>(key);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring from this phone once
    if (saved) setS({ ...saved, scanned: { ...saved.scanned, ...fromServer } });
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once
  }, [key]);
  useEffect(() => {
    if (loaded) saveState(key, s);
  }, [key, s, loaded]);
  const set = (patch: Partial<State>) => setS((prev) => ({ ...prev, ...patch }));

  const out = p.items.filter((i) => !i.backAt);
  const isBack = (i: Item) => (i.unitId ? Boolean(s.scanned[i.id]) : Boolean(s.ticks[i.id]));
  const isLost = (i: Item) => p.isOwner && !isBack(i) && s.lost[i.id]?.on && s.lost[i.id].reason.trim().length >= 3;
  const backNow = out.filter(isBack);
  const missing = out.filter((i) => !isBack(i) && !isLost(i));
  const backCount = p.items.length - out.length + backNow.length;
  const firstScan = Object.values(s.scanned)
    .map((x) => new Date(x))
    .sort((a, b) => a.getTime() - b.getTime())[0];

  // The late fee this return will give, shown before Finish: a changed time can add it or take it away.
  const typed = s.time.on && s.time.at ? new Date(`${s.time.at}:00+05:30`) : null;
  const earlier = p.items.flatMap((i) => (i.backAt ? [new Date(i.backAt).getTime()] : []));
  const feeAt = (d: Date) => lateFee(new Date(p.due.at), new Date(Math.max(d.getTime(), ...earlier)), p.due.graceHours, p.due.daily, p.due.lateRule);
  const at = typed ?? firstScan ?? null;
  const fee = at ? feeAt(at) : null;
  const scanFee = typed && firstScan ? feeAt(firstScan) : null;

  /** The booking a wrongly scanned item belongs to. */
  const [belongsTo, setBelongsTo] = useState<string | null>(null);
  const onReply = (r: ScanReply, k: string) => {
    signal(r.tone);
    setShown({ tone: r.tone, title: r.title, detail: r.detail, key: k });
    setBelongsTo(r.bookingCode ?? null);
    if (r.itemId && (r.result === "ok" || r.result === "already")) setS((prev) => ({ ...prev, scanned: { ...prev.scanned, [r.itemId!]: prev.scanned[r.itemId!] ?? new Date().toISOString() } }));
  };
  const queue = useScanQueue(`cfy_return_scans_${p.code}`, (x) => scanForBooking(p.code, "return", x), (r, x) => onReply(r, x.clientId));
  const onCode = async (raw: string, method: "camera" | "typed") => {
    setError(null);
    const k = newId();
    const r = await queue.submit(raw, method);
    if (r) return onReply(r, k);
    signal("waiting");
    setShown({ tone: "waiting", title: sc.waiting, detail: raw, key: k });
  };
  const firstDone = useRef(false);
  useEffect(() => {
    if (!loaded || !p.initialScan || firstDone.current) return;
    firstDone.current = true;
    void onCode(p.initialScan, "camera");
    router.replace(`/admin/bookings/${p.code}/return`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the saved state is back
  }, [loaded]);

  const finish = async () => {
    setError(null);
    if (queue.pending) return setError(sc.waitConfirm);
    if (!backNow.length && !out.some(isLost)) return setError(sc.needOne);
    if (s.time.on && (!s.time.at || s.time.reason.trim().length < 3)) return setError(c.reasonNeeded);
    setBusy(true);
    try {
      const r = await finishCheckIn(p.code, {
        ticks: Object.fromEntries(out.filter((i) => !i.unitId).map((i) => [i.id, Boolean(s.ticks[i.id])])),
        missingAccessories: Object.fromEntries(backNow.map((i) => [i.id, i.inBox.filter((_, n) => !s.box[`${i.id}-${n}`])])),
        returnedAt: s.time.on ? { at: s.time.at, reason: s.time.reason.trim() } : null,
        lost: Object.fromEntries(out.filter(isLost).map((i) => [i.id, s.lost[i.id].reason.trim()])),
      });
      if (!r.ok) return setError(r.error);
      clearState(key);
      // Everything back: go on to checking the gear. Part return: back to the booking.
      router.replace(missing.length ? `/admin/bookings/${p.code}?done=part` : `/admin/bookings/${p.code}/return`);
      router.refresh();
    } catch {
      setError(c.offline);
    } finally {
      setBusy(false);
    }
  };

  return (
    <WizardFrame
      title={c.returnTitle}
      code={p.code}
      steps={steps(p.hasDeposit)}
      current={0}
      back={null}
      next={() => void finish()}
      nextLabel={missing.length && missing.length < out.length ? fill(sc.finishPart, { n: missing.length }) : c.finishReturn}
      busy={busy}
      error={error}
      note={fill(sc.backOf, { n: backCount, total: p.items.length })}
      summary={p.summary}
    >
      {!online && <OfflineNotice forceShow />}
      <div className="flex flex-col gap-4">
        <p className="text-lg">{sc.returnIntro}</p>
        <p className="text-xl font-bold tabular max-md:sr-only" aria-live="polite">
          {fill(sc.backOf, { n: backCount, total: p.items.length })}
        </p>
        <Scanner onCode={onCode} paused={Boolean(shown) && shown?.tone !== "good"} goodKey={shown?.tone === "good" ? shown.key : null} />
        <WaitingNote n={queue.pending} />
        <ScanSheet shown={shown} onClose={() => setShown(null)} autoClose>
          {belongsTo && shown?.tone === "bad" && (
            <ButtonLink href={`/admin/bookings/${belongsTo}`} variant="secondary" className="self-start">
              {fill(sc.stillOutOpen, { code: belongsTo })}
            </ButtonLink>
          )}
        </ScanSheet>
        {missing.length > 0 && (
          <p className="flex items-start gap-2 text-muted">
            <ScanLine aria-hidden className="mt-0.5 size-5 shrink-0" />
            {fill(sc.stillToScan, { list: missing.map((i) => `${i.name}${i.shortCode ? ` ${i.shortCode}` : ""}`).join(", ") })}
          </p>
        )}

        {p.items.map((i) => {
          const done = Boolean(i.backAt) || isBack(i);
          return (
            <section key={i.id} className={cn("flex flex-col gap-2 rounded-card border bg-surface p-3", done ? "border-success" : isLost(i) ? "border-danger" : "border-line")}>
              <div className="flex items-start justify-between gap-3">
                <span className="flex flex-col">
                  <span className="font-semibold">{i.name}</span>
                  <span className="text-muted tabular">
                    {i.shortCode ? `${i.shortCode} · ` : ""}
                    {fill(c.serial, { serial: i.serial ?? "—" })}
                  </span>
                </span>
                {i.backAt ? (
                  <span className="shrink-0 font-semibold text-success">{fill(sc.backAt, { when: formatDayTime(new Date(i.backAt)) })}</span>
                ) : i.unitId ? (
                  s.scanned[i.id] ? (
                    <span className="flex shrink-0 items-center gap-1 font-semibold text-success">
                      <CircleCheck aria-hidden className="size-5" />
                      {sc.scannedOk}
                    </span>
                  ) : (
                    <span className="flex shrink-0 items-center gap-1 text-muted">
                      <ScanLine aria-hidden className="size-5" />
                      {sc.notScanned}
                    </span>
                  )
                ) : null}
              </div>
              {!i.backAt && !i.unitId && <Checkbox label={c.steps.items} checked={Boolean(s.ticks[i.id])} onChange={(e) => set({ ticks: { ...s.ticks, [i.id]: e.currentTarget.checked } })} />}
              {!i.backAt && isBack(i) && i.inBox.length > 0 && (
                <div className="flex flex-col">
                  <span className="text-sm text-muted">{c.inBox}</span>
                  {i.inBox.map((b, n) => (
                    <Checkbox key={n} label={b} checked={Boolean(s.box[`${i.id}-${n}`])} onChange={(e) => set({ box: { ...s.box, [`${i.id}-${n}`]: e.currentTarget.checked } })} />
                  ))}
                </div>
              )}
              {!i.backAt && !isBack(i) && p.isOwner && (
                <div className="flex flex-col gap-2">
                  <Checkbox label={sc.lostBox} checked={Boolean(s.lost[i.id]?.on)} onChange={(e) => set({ lost: { ...s.lost, [i.id]: { on: e.currentTarget.checked, reason: s.lost[i.id]?.reason ?? "" } } })} />
                  {s.lost[i.id]?.on && <ReasonField label={sc.lostWhat} reasons={t.reasons.lostByCustomer} value={s.lost[i.id].reason} onChange={(reason) => set({ lost: { ...s.lost, [i.id]: { on: true, reason } } })} />}
                </div>
              )}
            </section>
          );
        })}

        <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
          <p>
            <span className="font-semibold">{sc.returnTime}:</span> {at ? formatDayTime(at) : "—"}
          </p>
          {!typed && <p className="text-sm text-muted">{sc.returnTimeHint}</p>}
          {at && fee && (
            <p role="status" className={cn("flex items-start gap-2 font-medium", fee.fee > 0 ? "text-danger" : "text-success")}>
              {fee.fee > 0 ? <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" /> : <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0" />}
              {fee.fee > 0 ? fill(sc.lateFeeNow, { late: lateBy(new Date(p.due.at), new Date(Math.max(at.getTime(), ...earlier)), t.today.late), fee: formatRs(fee.fee) }) : fee.how === "in_time" ? c.notLate : c.noLateFee}
            </p>
          )}
          <Checkbox label={sc.changeTime} checked={s.time.on} onChange={(e) => set({ time: { ...s.time, on: e.currentTarget.checked, at: s.time.at || localValue(firstScan ?? new Date()) } })} />
          {s.time.on && (
            <div className="flex flex-col gap-3">
              <DateTimeField label={sc.returnTime} value={s.time.at} onChange={(at) => set({ time: { ...s.time, at } })} />
              <ReasonField label={sc.timeReason} reasons={t.reasons.returnTime} value={s.time.reason} onChange={(reason) => set({ time: { ...s.time, reason } })} />
              {fee && scanFee && scanFee.fee > fee.fee && (
                <p role="status" className="flex items-start gap-2 rounded-card bg-warning-tint p-3 font-medium text-warning">
                  <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
                  {fill(sc.lateFeeLost, { when: formatDayTime(firstScan), fee: formatRs(scanFee.fee) })}
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </WizardFrame>
  );
}
