"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, Plus, ScanLine, TriangleAlert } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Checkbox, RadioCard, TextField, inputClass } from "@/components/ui/Field";
import { Markdown } from "@/components/site/Markdown";
import { OfflineNotice } from "@/components/ui/OfflineNotice";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { formatRs } from "@/lib/format";
import { cn } from "@/lib/cn";
import { clearState, photoStore, savedState, saveState } from "@/lib/client/photo-store";
import { finishPickup, removePickupGear } from "@/app/admin/(app)/bookings/counter-actions";
import { addGearByScan, scanForBooking, swapScannedUnit } from "@/app/admin/(app)/scan/actions";
import type { ScanReply } from "@/lib/scan/service";
import { Scanner } from "@/components/admin/scan/Scanner";
import { ReasonField } from "@/components/admin/ReasonField";
import { ScanSheet, WaitingNote, signal, useScanQueue, type Shown } from "@/components/admin/scan/feedback";
import { PhotoTaker, SignaturePad, SlipPhoto, WizardFrame, uploadKept, useOnline, type Shot, type Summary } from "./parts";
import { newId } from "@/lib/new-id";
import { PickupIdPhotos } from "./PickupIdPhotos";

type Item = { id: string; name: string; serial: string | null; shortCode: string | null; unitId: string | null; inBox: string[]; added?: boolean };
type Method = "cash" | "bank_transfer";

export type PickupProps = {
  code: string;
  customerName: string;
  items: Item[];
  id: { type: string; photos: { label: string; url: string }[] } | null;
  money: { balance: number; deposit: number; depositTotal: number };
  /** The shop's account, read out or shown to a customer who pays by transfer at the counter. Null until it is in Settings. */
  bank: { bank: string; branch: string; name: string; number: string } | null;
  isOwner: boolean;
  terms: { version: number; body: string; draft: boolean };
  /** Items already scanned for this pickup (saved on the server, so any phone can continue). */
  scannedIds: string[];
  /** Opened from the Scan screen with this item's code: scan it straight away. */
  initialScan: string | null;
  summary: Summary;
};

type State = {
  step: number;
  idChecked: boolean;
  /** ID photos taken and saved during this pickup. */
  idSaved?: boolean;
  idNumber: string;
  ticks: Record<string, boolean>;
  scanned: Record<string, boolean>;
  skips: Record<string, string>;
  box: Record<string, boolean>;
  shots: Shot[];
  marks: string;
  balanceMethod: Method;
  depositMethod: Method;
  /** Photo of a bank transfer made now (optional). */
  slip?: Shot | null;
  lower: { on: boolean; amount: string; reason: string };
  signed: boolean;
  signaturePath: string | null;
};

const STEPS = ["id", "items", "photos", "money", "sign"];

export function PickupWizard(p: PickupProps) {
  const all = useMessages();
  const t = all.admin;
  const bt = all.booking;
  const c = t.counter;
  const router = useRouter();
  const online = useOnline();
  const key = `cfy_pickup_${p.code}`;
  const sigKey = `${p.code}-signature`;
  const [s, setS] = useState<State>({
    step: 0,
    idChecked: false,
    idNumber: "",
    ticks: {},
    scanned: Object.fromEntries(p.scannedIds.map((id) => [id, true])),
    skips: {},
    box: {},
    shots: [],
    marks: "",
    balanceMethod: "cash",
    depositMethod: "cash",
    lower: { on: false, amount: "", reason: "" },
    signed: false,
    signaturePath: null,
  });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Steps survive a reload or a dropped connection.
  useEffect(() => {
    const saved = savedState<State>(key);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring from this phone once
    if (saved) setS({ ...saved, scanned: { ...(saved.scanned ?? {}), ...Object.fromEntries(p.scannedIds.map((id) => [id, true])) }, skips: saved.skips ?? {}, signed: false, signaturePath: null });
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per booking: later server scans arrive as replies
  }, [key]);
  useEffect(() => {
    if (loaded) saveState(key, s);
  }, [key, s, loaded]);

  const set = (patch: Partial<State>) => setS((prev) => ({ ...prev, ...patch }));
  const setShots = (fn: (prev: Shot[]) => Shot[]) => setS((prev) => ({ ...prev, shots: fn(prev.shots) }));
  const go = (step: number) => {
    setError(null);
    set({ step });
    window.scrollTo({ top: 0 });
  };

  const sc = useMessages().admin.scan;
  const [shown, setShown] = useState<Shown | null>(null);
  const [swap, setSwap] = useState<ScanReply["swap"] | null>(null);
  /** The booking a ticked item is still marked as out with. */
  const [stillOut, setStillOut] = useState<string | null>(null);
  const [others, setOthers] = useState<NonNullable<ScanReply["others"]>>([]);
  // Gear added at pickup was added by scanning it, so it counts as scanned.
  const itemDone = (i: Item) => (i.unitId ? Boolean(s.scanned[i.id]) || Boolean(i.added) || (p.isOwner && (s.skips[i.id]?.trim().length ?? 0) >= 3) : Boolean(s.ticks[i.id]));
  const onReply = (r: ScanReply, key: string) => {
    signal(r.tone);
    setShown({ tone: r.tone, title: r.title, detail: r.detail, key });
    setSwap(r.swap ?? null);
    setStillOut(r.itemId ? (r.bookingCode ?? null) : null);
    setOthers(r.others ?? []);
    // Changed for another one: that one is ticked when it is scanned.
    if (r.itemId && r.result === "swapped") setS((prev) => ({ ...prev, scanned: { ...prev.scanned, [r.itemId!]: false } }));
    if (r.itemId && (r.result === "ok" || r.result === "already")) setS((prev) => ({ ...prev, scanned: { ...prev.scanned, [r.itemId!]: true } }));
  };
  const queue = useScanQueue(
    `cfy_pickup_scans_${p.code}`,
    (x) => scanForBooking(p.code, "pickup", x),
    (r, x) => onReply(r, x.clientId),
  );
  // "Add gear": the next scans add the scanned unit to the booking.
  const [adding, setAdding] = useState(false);
  const scannerTop = useRef<HTMLDivElement>(null);
  const onAdd = async (raw: string, method: "camera" | "typed") => {
    const key = newId();
    try {
      const r = await addGearByScan(p.code, { raw, method, clientId: key, scannedAt: new Date().toISOString() });
      signal(r.tone);
      setShown({ tone: r.tone, title: r.title, detail: r.detail, key });
      if (r.result === "added") router.refresh();
    } catch {
      signal("bad");
      setShown({ tone: "bad", title: c.offline, key });
    }
  };
  const onCode = async (raw: string, method: "camera" | "typed") => {
    setError(null);
    if (adding) return onAdd(raw, method);
    const key = newId();
    const r = await queue.submit(raw, method);
    if (r) return onReply(r, key);
    signal("waiting");
    setShown({ tone: "waiting", title: sc.waiting, detail: raw, key });
  };
  const applySwap = async (to: { itemId: string; unitId: string }, scanned: boolean) => {
    setBusy(true);
    try {
      const r = await swapScannedUnit(p.code, to.itemId, to.unitId, scanned);
      onReply(r, newId());
      if (r.result === "ok" || r.result === "swapped") router.refresh();
    } catch {
      setError(c.offline);
    } finally {
      setBusy(false);
    }
  };
  // Opened from the Scan screen: that item is scanned once, then the address is cleaned.
  const firstScan = useRef(false);
  useEffect(() => {
    if (!loaded || !p.initialScan || firstScan.current) return;
    firstScan.current = true;
    void onCode(p.initialScan, "camera");
    router.replace(`/admin/bookings/${p.code}/pickup`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the saved steps are back
  }, [loaded]);
  const scannedCount = p.items.filter(itemDone).length;
  // Accessories: staff tick what goes out with each item; anything not ticked isn't given.
  const unticked = (i: Item) => i.inBox.filter((_, n) => !s.box[`${i.id}-${n}`]);
  const allTicked = p.items.every(itemDone);
  const removeAdded = async (i: Item) => {
    setBusy(true);
    setError(null);
    try {
      const r = await removePickupGear(p.code, i.id);
      if (!r.ok) return setError(r.error);
      router.refresh();
    } catch {
      setError(c.offline);
    } finally {
      setBusy(false);
    }
  };
  const depositToTake = s.lower.on && s.lower.amount !== "" ? Math.max(0, p.money.deposit - (p.money.depositTotal - Number(s.lower.amount))) : p.money.deposit;
  // What the customer transfers now: rental, deposit or both.
  const byBank = (s.balanceMethod === "bank_transfer" ? p.money.balance : 0) + (s.depositMethod === "bank_transfer" ? depositToTake : 0);

  const next = async () => {
    setError(null);
    if (s.step === 0 && !p.id && !s.idSaved) return setError(c.idPhotoFirst);
    if (s.step === 0 && !s.idChecked) return setError(c.idIntro);
    if (s.step === 1 && queue.pending) return setError(sc.waitConfirm);
    if (s.step === 1 && !allTicked) return setError(sc.allScanned);
    if (s.step === 3 && s.lower.on && (s.lower.amount === "" || Number(s.lower.amount) >= p.money.depositTotal || s.lower.reason.trim().length < 3)) return setError(c.reasonNeeded);
    if (s.step < STEPS.length - 1) return go(s.step + 1);
    if (!s.signed) return setError(c.mustSign);

    // Finish: upload anything still on the phone, then record the pickup.
    setBusy(true);
    try {
      const shots = await Promise.all(s.shots.map(async (x) => (x.path ? x : { ...x, path: await uploadKept(p.code, "pickup", "photo", x.key) })));
      setShots(() => shots);
      // Only a transfer has a slip: a photo taken before switching to cash is left out.
      const slipPath = byBank > 0 && s.slip ? (s.slip.path ?? (await uploadKept(p.code, "pickup", "slip", s.slip.key))) : null;
      if (byBank > 0 && s.slip && !slipPath) return setError(c.uploadFailed);
      const sig = s.signaturePath ?? (await uploadKept(p.code, "pickup", "signature", sigKey));
      if (sig) set({ signaturePath: sig });
      if (shots.some((x) => !x.path) || !sig) return setError(c.uploadFailed);
      const r = await finishPickup(p.code, {
        idChecked: true,
        idNumber: s.idNumber || undefined,
        ticks: Object.fromEntries(p.items.map((i) => [i.id, Boolean(s.ticks[i.id])])),
        marks: s.marks || undefined,
        photos: shots.map((x) => ({ path: x.path!, itemId: x.itemId })),
        balanceMethod: s.balanceMethod,
        depositMethod: s.depositMethod,
        slipPath,
        lowerDeposit: s.lower.on ? { amount: Number(s.lower.amount), reason: s.lower.reason } : null,
        signaturePath: sig,
        notGiven: Object.fromEntries(p.items.filter((i) => unticked(i).length).map((i) => [i.id, unticked(i)])),
        skips: p.isOwner ? Object.fromEntries(p.items.filter((i) => i.unitId && !s.scanned[i.id] && (s.skips[i.id]?.trim().length ?? 0) >= 3).map((i) => [i.id, s.skips[i.id].trim()])) : {},
      });
      if (!r.ok) return setError(r.error);
      clearState(key);
      await Promise.all([...s.shots.map((x) => photoStore.remove(x.key)), photoStore.remove(sigKey), ...(s.slip ? [photoStore.remove(s.slip.key)] : [])]);
      router.replace(`/admin/bookings/${p.code}?done=pickup`);
    } catch {
      setError(c.offline);
    } finally {
      setBusy(false);
    }
  };

  const method = (name: string, value: Method, onChange: (m: Method) => void) => (
    <div className="grid grid-cols-2 gap-2">
      {(["cash", "bank_transfer"] as const).map((m) => (
        <RadioCard key={m} name={name} label={c.methods[m]} checked={value === m} onChange={() => onChange(m)} />
      ))}
    </div>
  );

  return (
    <WizardFrame
      title={c.pickupTitle}
      code={p.code}
      steps={STEPS}
      current={s.step}
      back={s.step > 0 ? () => go(s.step - 1) : null}
      next={next}
      nextLabel={s.step === STEPS.length - 1 ? c.finishPickup : c.next}
      busy={busy}
      error={error}
      note={s.step === 1 ? fill(sc.scannedOf, { n: scannedCount, total: p.items.length }) : undefined}
      summary={p.summary}
    >
      {!online && <OfflineNotice forceShow />}

      {s.step === 0 && (
        <>
          <p className="text-lg">{c.idIntro}</p>
          <p className="font-semibold">{p.customerName}</p>
          {!p.id && !s.idSaved && <PickupIdPhotos code={p.code} onSaved={() => set({ idSaved: true })} />}
          {!p.id && s.idSaved && (
            <p className="flex items-center gap-2 font-medium text-success">
              <CircleCheck aria-hidden className="size-5" />
              {c.idPhotoSaved}
            </p>
          )}
          {p.id && !p.id.photos.length && <p className="text-muted">{c.idOnFileStaff}</p>}
          {p.id?.photos.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {p.id.photos.map((ph) => (
                <figure key={ph.label} className="flex flex-col gap-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={ph.url} alt={ph.label} className="w-full rounded border border-line bg-off-white object-contain" referrerPolicy="no-referrer" />
                  <figcaption className="text-sm text-muted">{ph.label}</figcaption>
                </figure>
              ))}
            </div>
          ) : null}
          <Checkbox label={fill(c.idOriginal, { type: p.id?.type ?? "ID" })} checked={s.idChecked} onChange={(e) => set({ idChecked: e.currentTarget.checked })} />
          <TextField label={c.idNumber} optional value={s.idNumber} onChange={(e) => set({ idNumber: e.currentTarget.value })} autoComplete="off" />
        </>
      )}

      {s.step === 1 && (
        <div className="flex flex-col gap-4">
          <div ref={scannerTop} className="scroll-mt-20" />
          {adding ? (
            <div className="flex flex-col gap-2 rounded-card border-2 border-info bg-info-tint p-3 text-info sm:flex-row sm:items-center">
              <p className="flex-1 font-semibold">{c.addingIntro}</p>
              <Button variant="secondary" onClick={() => setAdding(false)}>
                {c.addingDone}
              </Button>
            </div>
          ) : (
            <p className="text-lg">{sc.itemsIntro}</p>
          )}
          <p className="text-xl font-bold tabular max-md:sr-only" aria-live="polite">
            {fill(sc.scannedOf, { n: scannedCount, total: p.items.length })}
          </p>
          <Scanner onCode={onCode} paused={Boolean(shown) && shown?.tone !== "good"} goodKey={shown?.tone === "good" ? shown.key : null} />
          <WaitingNote n={queue.pending} />
          <ScanSheet shown={shown} onClose={() => setShown(null)} autoClose>
            {swap && (
              <Button variant="secondary" className="self-start" loading={busy} onClick={() => void applySwap(swap, true)}>
                {fill(sc.useInstead, { unit: swap.shortCode })}
              </Button>
            )}
            {others.map((o) => (
              <Button key={o.unitId} variant="secondary" className="self-start" disabled={busy} onClick={() => void applySwap(o, false)}>
                {fill(sc.useInstead, { unit: o.shortCode })}
              </Button>
            ))}
            {stillOut && shown?.tone === "warn" && (
              <ButtonLink href={`/admin/bookings/${stillOut}`} variant="secondary" className="self-start">
                {fill(sc.stillOutOpen, { code: stillOut })}
              </ButtonLink>
            )}
          </ScanSheet>
          {p.items.map((i) => (
            <section key={i.id} className={cn("flex flex-col gap-2 rounded-card border bg-surface p-3", itemDone(i) ? "border-success" : "border-line")}>
              <div className="flex items-start justify-between gap-3">
                <span className="flex flex-col">
                  <span className="font-semibold">{i.name}</span>
                  <span className="text-muted tabular">
                    {i.shortCode ? `${i.shortCode} · ` : ""}
                    {fill(c.serial, { serial: i.serial ?? "—" })}
                  </span>
                  {i.added && <span className="text-sm font-medium text-info">{c.extraAddedHere}</span>}
                </span>
                {i.unitId &&
                  (s.scanned[i.id] || i.added ? (
                    <span className="flex shrink-0 items-center gap-1 font-semibold text-success">
                      <CircleCheck aria-hidden className="size-5" />
                      {sc.scannedOk}
                    </span>
                  ) : (
                    <span className="flex shrink-0 items-center gap-1 text-muted">
                      <ScanLine aria-hidden className="size-5" />
                      {sc.notScanned}
                    </span>
                  ))}
              </div>
              {!i.unitId && <Checkbox label={c.steps.items} checked={Boolean(s.ticks[i.id])} onChange={(e) => set({ ticks: { ...s.ticks, [i.id]: e.currentTarget.checked } })} />}
              {i.unitId && !s.scanned[i.id] && !i.added && p.isOwner && (
                <ReasonField label={sc.skip} hint={sc.skipReason} optional none={sc.skipNone} reasons={t.reasons.skipScan} value={s.skips[i.id] ?? ""} onChange={(reason) => set({ skips: { ...s.skips, [i.id]: reason } })} />
              )}
              {i.inBox.length > 0 && (
                <div className="flex flex-col">
                  <span className="text-sm text-muted">{c.inBoxGive}</span>
                  {i.inBox.map((b, n) => (
                    <Checkbox key={n} label={b} checked={Boolean(s.box[`${i.id}-${n}`])} onChange={(e) => set({ box: { ...s.box, [`${i.id}-${n}`]: e.currentTarget.checked } })} />
                  ))}
                </div>
              )}
              {i.added && (
                <Button variant="ghost" className="self-start" disabled={busy} onClick={() => void removeAdded(i)}>
                  {c.extraRemove}
                </Button>
              )}
            </section>
          ))}
          {!adding && (
            <Button
              variant="secondary"
              className="self-start"
              onClick={() => {
                setAdding(true);
                setError(null);
                scannerTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              <Plus aria-hidden className="size-5" />
              {c.extraAdd}
            </Button>
          )}
        </div>
      )}

      {s.step === 2 && (
        <>
          <p className="text-lg">{c.photosIntro}</p>
          {p.items.map((i) => (
            <PhotoTaker key={i.id} code={p.code} kind="pickup" itemId={i.id} label={`${i.name} · ${i.serial ?? ""}`} shots={s.shots} onChange={setShots} />
          ))}
          <label className="flex flex-col gap-1.5">
            <span className="font-medium">{c.marks}</span>
            <textarea rows={3} className={cn(inputClass, "py-2")} value={s.marks} onChange={(e) => set({ marks: e.currentTarget.value })} />
          </label>
        </>
      )}

      {s.step === 3 && (
        <>
          <p className="text-lg">{fill(c.moneyIntro, { deposit: p.money.depositTotal })}</p>
          <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-semibold">{c.balance}</span>
              <span className="text-2xl font-bold tabular">{formatRs(p.money.balance)}</span>
            </div>
            {p.money.balance > 0 ? method("balance", s.balanceMethod, (m) => set({ balanceMethod: m })) : <p className="text-muted">{c.nothingDue}</p>}
          </section>
          {/* No deposit on this booking (deposits switched off): nothing to show. */}
          {p.money.depositTotal > 0 && (
            <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold">{c.deposit}</span>
                <span className="text-2xl font-bold tabular">{formatRs(depositToTake)}</span>
              </div>
              {depositToTake > 0 ? method("deposit", s.depositMethod, (m) => set({ depositMethod: m })) : <p className="text-muted">{c.nothingDue}</p>}
              {p.isOwner && p.money.deposit > 0 && (
                <>
                  <Checkbox label={c.lowerDeposit} checked={s.lower.on} onChange={(e) => set({ lower: { ...s.lower, on: e.currentTarget.checked } })} />
                  {s.lower.on && (
                    <div className="flex flex-col gap-3">
                      <TextField label={c.newDeposit} inputMode="numeric" value={s.lower.amount} onChange={(e) => set({ lower: { ...s.lower, amount: e.currentTarget.value.replace(/\D/g, "") } })} />
                      <ReasonField label={c.lowerReason} reasons={t.reasons.lowerDeposit} value={s.lower.reason} onChange={(reason) => set({ lower: { ...s.lower, reason } })} />
                    </div>
                  )}
                </>
              )}
            </section>
          )}
          {byBank > 0 && (
            <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
              <h2 className="font-semibold">{c.bankTitle}</h2>
              {p.bank ? (
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1">
                  {[
                    [bt.amount, formatRs(byBank)],
                    [bt.accountNumber, p.bank.number],
                    [bt.accountName, p.bank.name],
                    [bt.bankName, p.bank.bank],
                    [bt.bankBranch, p.bank.branch],
                    [bt.reference, p.code],
                  ].map(([label, value], n) =>
                    value ? (
                      <Fragment key={label}>
                        <dt className="text-muted">{label}</dt>
                        <dd className={cn("break-words tabular", n < 2 ? "text-xl font-bold" : "font-medium")}>{value}</dd>
                      </Fragment>
                    ) : null,
                  )}
                </dl>
              ) : (
                <p className="text-muted">{c.bankMissing}</p>
              )}
              <p className="flex items-start gap-2 rounded-card bg-warning-tint p-3 font-medium text-warning">
                <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
                {c.bankCheck}
              </p>
              <div className="flex flex-col gap-1.5">
                <span className="font-medium">
                  {c.slipPhotoLabel} <span className="font-normal text-muted">({all.fields.optional})</span>
                </span>
                <SlipPhoto code={p.code} slip={s.slip ?? null} onChange={(fn) => setS((prev) => ({ ...prev, slip: fn(prev.slip ?? null) }))} />
              </div>
            </section>
          )}
        </>
      )}

      {s.step === 4 && (
        <>
          <p className="text-lg">{c.signIntro}</p>
          {p.terms.draft && <p className="font-semibold text-danger">{c.draftTerms}</p>}
          <section className="flex max-h-56 flex-col gap-2 overflow-y-auto md:max-h-80 rounded-card border border-line bg-surface p-4">
            <h2 className="font-semibold">{fill(c.termsVersion, { v: p.terms.version })}</h2>
            <Markdown source={p.terms.body} />
          </section>
          <SignaturePad storeKey={sigKey} signed={s.signed} onSigned={(ok) => set({ signed: ok, signaturePath: null })} />
        </>
      )}
    </WizardFrame>
  );
}
