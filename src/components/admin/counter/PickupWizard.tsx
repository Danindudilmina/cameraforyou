"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Checkbox, RadioCard, TextField, inputClass } from "@/components/ui/Field";
import { Markdown } from "@/components/site/Markdown";
import { OfflineNotice } from "@/components/ui/OfflineNotice";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { formatRs } from "@/lib/format";
import { cn } from "@/lib/cn";
import { clearState, photoStore, savedState, saveState } from "@/lib/client/photo-store";
import { finishPickup } from "@/app/admin/(app)/bookings/counter-actions";
import { PhotoTaker, SignaturePad, WizardFrame, uploadKept, useOnline, type Shot } from "./parts";

type Item = { id: string; name: string; serial: string | null; inBox: string[] };
type Method = "cash" | "bank_transfer";

export type PickupProps = {
  code: string;
  customerName: string;
  items: Item[];
  id: { type: string; photos: { label: string; url: string }[] } | null;
  money: { balance: number; deposit: number; depositTotal: number };
  isOwner: boolean;
  terms: { version: number; body: string; draft: boolean };
};

type State = {
  step: number;
  idChecked: boolean;
  idNumber: string;
  ticks: Record<string, boolean>;
  box: Record<string, boolean>;
  shots: Shot[];
  marks: string;
  balanceMethod: Method;
  depositMethod: Method;
  lower: { on: boolean; amount: string; reason: string };
  signed: boolean;
  signaturePath: string | null;
};

const STEPS = ["id", "items", "photos", "money", "sign"];

export function PickupWizard(p: PickupProps) {
  const c = useMessages().admin.counter;
  const router = useRouter();
  const online = useOnline();
  const key = `cfy_pickup_${p.code}`;
  const sigKey = `${p.code}-signature`;
  const [s, setS] = useState<State>({
    step: 0,
    idChecked: false,
    idNumber: "",
    ticks: {},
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
    if (saved) setS({ ...saved, signed: false, signaturePath: null });
    setLoaded(true);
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

  const allTicked = p.items.every((i) => s.ticks[i.id] && i.inBox.every((b, n) => s.box[`${i.id}-${n}`]));
  const depositToTake = s.lower.on && s.lower.amount !== "" ? Math.max(0, p.money.deposit - (p.money.depositTotal - Number(s.lower.amount))) : p.money.deposit;

  const next = async () => {
    setError(null);
    if (s.step === 0 && !s.idChecked) return setError(c.idIntro);
    if (s.step === 1 && !allTicked) return setError(c.allTicked);
    if (s.step === 3 && s.lower.on && (s.lower.amount === "" || Number(s.lower.amount) >= p.money.depositTotal || s.lower.reason.trim().length < 3)) return setError(c.reasonNeeded);
    if (s.step < STEPS.length - 1) return go(s.step + 1);
    if (!s.signed) return setError(c.mustSign);

    // Finish: upload anything still on the phone, then record the pickup.
    setBusy(true);
    try {
      const shots = await Promise.all(s.shots.map(async (x) => (x.path ? x : { ...x, path: await uploadKept(p.code, "pickup", "photo", x.key) })));
      setShots(() => shots);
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
        lowerDeposit: s.lower.on ? { amount: Number(s.lower.amount), reason: s.lower.reason } : null,
        signaturePath: sig,
      });
      if (!r.ok) return setError(r.error);
      clearState(key);
      await Promise.all([...s.shots.map((x) => photoStore.remove(x.key)), photoStore.remove(sigKey)]);
      router.push(`/admin/bookings/${p.code}?done=pickup`);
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
    >
      {!online && <OfflineNotice forceShow />}

      {s.step === 0 && (
        <>
          <p className="text-lg">{c.idIntro}</p>
          <p className="font-semibold">{p.customerName}</p>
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
          ) : (
            <p className="text-muted">{c.idNotUploaded}</p>
          )}
          <Checkbox label={fill(c.idOriginal, { type: p.id?.type ?? "ID" })} checked={s.idChecked} onChange={(e) => set({ idChecked: e.currentTarget.checked })} />
          <TextField label={c.idNumber} optional value={s.idNumber} onChange={(e) => set({ idNumber: e.currentTarget.value })} autoComplete="off" />
        </>
      )}

      {s.step === 1 && (
        <>
          <p className="text-lg">{c.itemsIntro}</p>
          {p.items.map((i) => (
            <section key={i.id} className={cn("flex flex-col rounded-card border bg-surface p-3", s.ticks[i.id] ? "border-success" : "border-line")}>
              <Checkbox
                label={
                  <span className="flex flex-col">
                    <span className="font-semibold">{i.name}</span>
                    <span className="text-muted tabular">{fill(c.serial, { serial: i.serial ?? "—" })}</span>
                  </span>
                }
                checked={Boolean(s.ticks[i.id])}
                onChange={(e) => set({ ticks: { ...s.ticks, [i.id]: e.currentTarget.checked } })}
              />
              {i.inBox.length > 0 && (
                <div className="ml-8 flex flex-col">
                  <span className="text-sm text-muted">{c.inBox}</span>
                  {i.inBox.map((b, n) => (
                    <Checkbox key={n} label={b} checked={Boolean(s.box[`${i.id}-${n}`])} onChange={(e) => set({ box: { ...s.box, [`${i.id}-${n}`]: e.currentTarget.checked } })} />
                  ))}
                </div>
              )}
            </section>
          ))}
        </>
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
          <p className="text-lg">{c.moneyIntro}</p>
          <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-semibold">{c.balance}</span>
              <span className="text-2xl font-bold tabular">{formatRs(p.money.balance)}</span>
            </div>
            {p.money.balance > 0 ? method("balance", s.balanceMethod, (m) => set({ balanceMethod: m })) : <p className="text-muted">{c.nothingDue}</p>}
          </section>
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
                    <TextField label={c.lowerReason} value={s.lower.reason} onChange={(e) => set({ lower: { ...s.lower, reason: e.currentTarget.value } })} />
                  </div>
                )}
              </>
            )}
          </section>
        </>
      )}

      {s.step === 4 && (
        <>
          <p className="text-lg">{c.signIntro}</p>
          {p.terms.draft && <p className="font-semibold text-danger">{c.draftTerms}</p>}
          <section className="flex max-h-80 flex-col gap-2 overflow-y-auto rounded-card border border-line bg-surface p-4">
            <h2 className="font-semibold">{fill(c.termsVersion, { v: p.terms.version })}</h2>
            <Markdown source={p.terms.body} />
          </section>
          <SignaturePad storeKey={sigKey} signed={s.signed} onSigned={(ok) => set({ signed: ok, signaturePath: null })} />
        </>
      )}
    </WizardFrame>
  );
}
