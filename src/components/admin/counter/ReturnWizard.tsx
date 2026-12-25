"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, RadioCard, SelectField, TextField, inputClass } from "@/components/ui/Field";
import { OfflineNotice } from "@/components/ui/OfflineNotice";
import { ReasonField } from "@/components/admin/ReasonField";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { formatRs } from "@/lib/format";
import { cn } from "@/lib/cn";
import { settleDeposit, type Charge } from "@/lib/booking/counter";
import { clearState, photoStore, savedState, saveState } from "@/lib/client/photo-store";
import { finishReturn } from "@/app/admin/(app)/bookings/counter-actions";
import { BankTransfer, PhotoTaker, WizardFrame, uploadKept, useOnline, type BankAccount, type Shot, type Summary } from "./parts";
import { newId } from "@/lib/new-id";

type Item = { id: string; name: string; serial: string | null; inBox: string[]; pickupPhotos: string[]; lost: boolean };
type Method = "cash" | "bank_transfer";

export type ReturnProps = {
  code: string;
  items: Item[];
  quote: { lateFee: number; lateHow: "in_time" | "off" | "hourly" | "step" | "beyond"; lateUpTo: number; hoursLate: number; rentalOwed: number; depositHeld: number };
  /** False while deposits are off for this booking: the step is then called Payment. */
  hasDeposit: boolean;
  bank: BankAccount | null;
  summary: Summary;
};

type Damage = { key: string; itemId: string; what: string; charge: string };
type State = {
  step: number;
  shots: Shot[];
  damages: Damage[];
  lower: { on: boolean; amount: string; reason: string };
  backMethod: Method;
  payMethod: Method;
  /** Photo of a bank transfer made now (optional). */
  slip?: Shot | null;
  units: Record<string, { to: "available" | "maintenance"; days: string }>;
  notes: string;
};

/** Part B steps 2 to 6. Step 1 (items back) is the check-in screen before this. */
const stepsFor = (hasDeposit: boolean) => ["checkIn", "photos", "charges", hasDeposit ? "deposit" : "payment", "units"];

export function ReturnWizard(p: ReturnProps) {
  const STEPS = stepsFor(p.hasDeposit);
  const t = useMessages().admin;
  const c = t.counter;
  const router = useRouter();
  const online = useOnline();
  const key = `cfy_return_${p.code}`;
  const [s, setS] = useState<State>({
    step: 1,
    shots: [],
    damages: [],
    lower: { on: false, amount: "", reason: "" },
    backMethod: "cash",
    payMethod: "cash",
    units: {},
    notes: "",
  });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const saved = savedState<State>(key);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring from this phone once
    if (saved && saved.step >= 1) setS(saved);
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

  const late = s.lower.on && s.lower.amount !== "" ? Math.min(p.quote.lateFee, Number(s.lower.amount)) : p.quote.lateFee;
  const charges: Charge[] = [
    { kind: "balance", amount: p.quote.rentalOwed, note: c.rentalOwed },
    { kind: "late_fee", amount: late, note: c.lateFee },
    ...s.damages.map((d) => ({ kind: "damage_charge" as const, amount: Number(d.charge || 0), note: d.what })),
  ];
  const settle = settleDeposit(p.quote.depositHeld, charges, s.backMethod, s.payMethod);
  const byBank = s.payMethod === "bank_transfer" ? settle.customerPays : 0;

  const next = async () => {
    setError(null);
    if (s.step === 2) {
      if (s.damages.some((d) => d.what.trim().length < 3)) return setError(c.damageNeeded);
      if (s.lower.on && (s.lower.amount === "" || s.lower.reason.trim().length < 3)) return setError(c.reasonNeeded);
    }
    if (s.step < STEPS.length - 1) return go(s.step + 1);

    setBusy(true);
    try {
      const shots = await Promise.all(s.shots.map(async (x) => (x.path ? x : { ...x, path: await uploadKept(p.code, "return", "photo", x.key) })));
      setShots(() => shots);
      if (shots.some((x) => !x.path)) return setError(c.uploadFailed);
      // Only a transfer has a slip: a photo taken before switching to cash is left out.
      const slipPath = byBank > 0 && s.slip ? (s.slip.path ?? (await uploadKept(p.code, "return", "slip", s.slip.key))) : null;
      if (byBank > 0 && s.slip && !slipPath) return setError(c.uploadFailed);
      const r = await finishReturn(p.code, {
        photos: shots.map((x) => ({ path: x.path!, itemId: x.itemId })),
        damages: s.damages.map((d) => ({ itemId: d.itemId, what: d.what.trim(), charge: Number(d.charge || 0) })),
        lateFeeOverride: s.lower.on ? { amount: Number(s.lower.amount), reason: s.lower.reason } : null,
        backMethod: s.backMethod,
        payMethod: s.payMethod,
        slipPath,
        units: Object.fromEntries(p.items.map((i) => [i.id, { to: s.units[i.id]?.to ?? "available", days: Number(s.units[i.id]?.days || 3) }])),
        notes: s.notes || undefined,
      });
      if (!r.ok) return setError(r.error);
      clearState(key);
      await Promise.all([...s.shots, ...(s.slip ? [s.slip] : [])].map((x) => photoStore.remove(x.key)));
      router.replace(`/admin/bookings/${p.code}?done=return`);
    } catch {
      setError(c.offline);
    } finally {
      setBusy(false);
    }
  };

  const methodPick = (name: string, value: Method, onChange: (m: Method) => void) => (
    <div className="grid grid-cols-2 gap-2">
      {(["cash", "bank_transfer"] as const).map((m) => (
        <RadioCard key={m} name={name} label={c.methods[m]} checked={value === m} onChange={() => onChange(m)} />
      ))}
    </div>
  );
  const row = (label: string, amount: number, strong = false) => (
    <div className={cn("flex items-baseline justify-between gap-2", strong && "border-t border-line pt-2")}>
      <span className={strong ? "font-semibold" : ""}>{label}</span>
      <span className={cn("tabular", strong ? "text-2xl font-bold" : "")}>{formatRs(amount)}</span>
    </div>
  );

  return (
    <WizardFrame
      title={t.scan.inspectTitle}
      code={p.code}
      steps={STEPS}
      current={s.step}
      back={s.step > 1 ? () => go(s.step - 1) : null}
      next={next}
      nextLabel={s.step === STEPS.length - 1 ? (p.hasDeposit ? t.scan.finishInspect : t.scan.finishInspectPlain) : c.next}
      busy={busy}
      error={error}
      summary={p.summary}
    >
      {!online && <OfflineNotice forceShow />}

      {s.step === 1 && (
        <>
          <p className="text-lg">{c.compareIntro}</p>
          {p.items
            .filter((i) => !i.lost)
            .map((i) => (
              <section key={i.id} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-3">
                <span className="font-semibold">
                  {i.name} · {i.serial ?? ""}
                </span>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <span className="font-semibold">{c.atPickup}</span>
                    {i.pickupPhotos.length ? (
                      <div className="flex flex-wrap gap-2">
                        {i.pickupPhotos.map((u) => (
                          <a key={u} href={u} target="_blank" rel="noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={u} alt={c.atPickup} className="size-24 rounded border border-line object-cover" referrerPolicy="no-referrer" />
                          </a>
                        ))}
                      </div>
                    ) : (
                      <p className="flex min-h-11 items-center text-muted md:min-h-24">{c.noPickupPhotos}</p>
                    )}
                  </div>
                  <PhotoTaker code={p.code} kind="return" itemId={i.id} label={c.now} countBeside shots={s.shots} onChange={setShots} />
                </div>
              </section>
            ))}
        </>
      )}

      {s.step === 2 && (
        <>
          <p className="text-lg">{c.chargesIntro}</p>
          <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
            <h2 className="font-semibold">{c.lateFee}</h2>
            {p.quote.lateFee > 0 ? (
              <>
                <p>{fill(c.lateBy[p.quote.lateHow === "step" || p.quote.lateHow === "beyond" ? p.quote.lateHow : "hourly"], { hours: Math.ceil(p.quote.hoursLate - 1e-9), upTo: p.quote.lateUpTo })}</p>
                {row(c.lateFee, late)}
                <Checkbox label={c.lowerLate} checked={s.lower.on} onChange={(e) => set({ lower: { ...s.lower, on: e.currentTarget.checked } })} />
                {s.lower.on && (
                  <div className="flex flex-col gap-3">
                    <TextField label={c.lateFee} inputMode="numeric" value={s.lower.amount} onChange={(e) => set({ lower: { ...s.lower, amount: e.currentTarget.value.replace(/\D/g, "") } })} />
                    <ReasonField label={c.lowerReason} reasons={t.reasons.lowerLateFee} value={s.lower.reason} onChange={(reason) => set({ lower: { ...s.lower, reason } })} />
                  </div>
                )}
              </>
            ) : (
              <p className="text-success">{p.quote.lateHow === "in_time" ? c.notLate : c.noLateFee}</p>
            )}
          </section>
          {p.quote.rentalOwed > 0 && <section className="rounded-card border border-line bg-surface p-4">{row(c.rentalOwed, p.quote.rentalOwed)}</section>}
          <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
            <h2 className="font-semibold">{c.damage}</h2>
            {s.damages.map((d, n) => (
              <div key={d.key} className="flex flex-col gap-2 border-b border-line pb-3">
                <SelectField label={c.damageItem} value={d.itemId} onChange={(e) => set({ damages: s.damages.map((x, m) => (m === n ? { ...x, itemId: e.currentTarget.value } : x)) })}>
                  {p.items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} · {i.serial ?? ""}
                      {i.lost ? ` · ${c.missing}` : ""}
                    </option>
                  ))}
                </SelectField>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium">{c.damageWhat}</span>
                  <textarea rows={2} className={cn(inputClass, "py-2")} value={d.what} onChange={(e) => set({ damages: s.damages.map((x, m) => (m === n ? { ...x, what: e.currentTarget.value } : x)) })} />
                </label>
                <TextField label={c.damageCharge} inputMode="numeric" value={d.charge} onChange={(e) => set({ damages: s.damages.map((x, m) => (m === n ? { ...x, charge: e.currentTarget.value.replace(/\D/g, "") } : x)) })} />
                <Button variant="danger" className="self-start" onClick={() => set({ damages: s.damages.filter((_, m) => m !== n) })}>
                  <Trash2 aria-hidden className="size-5" />
                  {c.removeDamage}
                </Button>
              </div>
            ))}
            <Button variant="secondary" className="self-start" onClick={() => set({ damages: [...s.damages, { key: newId(), itemId: p.items[0]?.id ?? "", what: "", charge: "" }] })}>
              <Plus aria-hidden className="size-5" />
              {c.addDamage}
            </Button>
          </section>
        </>
      )}

      {s.step === 3 && (
        <>
          {/* No deposit held (deposits switched off): only the charges, if any. */}
          <p className="text-lg">{p.quote.depositHeld > 0 ? c.depositIntro : settle.customerPays > 0 ? c.noDepositIntro : c.nothingToPay}</p>
          <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4">
            {p.quote.depositHeld > 0 && row(c.depositHeld, p.quote.depositHeld)}
            {row(c.charges, settle.charged)}
            {settle.customerPays > 0
              ? row(c.customerPays, settle.customerPays, true)
              : p.quote.depositHeld > 0 && row(c.toReturn, settle.depositBack, true)}
          </section>
          {settle.depositBack > 0 && (
            <section className="flex flex-col gap-2">
              <span className="font-semibold">{c.returnMethod}</span>
              {methodPick("back", s.backMethod, (m) => set({ backMethod: m }))}
              {s.backMethod === "bank_transfer" && <p className="text-sm text-muted">{c.bankLater}</p>}
            </section>
          )}
          {settle.customerPays > 0 && (
            <section className="flex flex-col gap-2">
              <span className="font-semibold">{c.paidBy}</span>
              {methodPick("pay", s.payMethod, (m) => set({ payMethod: m }))}
            </section>
          )}
          {byBank > 0 && <BankTransfer code={p.code} kind="return" amount={byBank} bank={p.bank} check={c.bankCheckReturn} slip={s.slip ?? null} onSlip={(fn) => setS((prev) => ({ ...prev, slip: fn(prev.slip ?? null) }))} />}
        </>
      )}

      {s.step === 4 && (
        <>
          <p className="text-lg">{c.unitsIntro}</p>
          {p.items
            .filter((i) => !i.lost)
            .map((i) => {
              const u = s.units[i.id] ?? { to: "available" as const, days: "3" };
              return (
                <section key={i.id} className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3">
                  <span className="font-semibold">
                    {i.name} · {i.serial ?? ""}
                  </span>
                  <RadioCard name={`unit-${i.id}`} label={c.available} checked={u.to === "available"} onChange={() => set({ units: { ...s.units, [i.id]: { ...u, to: "available" } } })} />
                  <RadioCard name={`unit-${i.id}`} label={c.toMaintenance} checked={u.to === "maintenance"} onChange={() => set({ units: { ...s.units, [i.id]: { ...u, to: "maintenance" } } })} />
                  {u.to === "maintenance" && (
                    <TextField label={c.maintenanceDays} inputMode="numeric" value={u.days} onChange={(e) => set({ units: { ...s.units, [i.id]: { ...u, days: e.currentTarget.value.replace(/\D/g, "").slice(0, 2) } } })} />
                  )}
                </section>
              );
            })}
          <label className="flex flex-col gap-1.5">
            <span className="font-medium">{t.extra.notes}</span>
            <textarea rows={2} className={cn(inputClass, "py-2")} value={s.notes} onChange={(e) => set({ notes: e.currentTarget.value })} />
          </label>
        </>
      )}
    </WizardFrame>
  );
}
