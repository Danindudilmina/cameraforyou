"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { SelectField, TextField, inputClass } from "@/components/ui/Field";
import { DateTimeField, DateTimeRangeField } from "@/components/ui/DatePickers";
import { ReasonField } from "@/components/admin/ReasonField";
import { useOneOpen } from "@/components/admin/useOneOpen";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { colomboLocalInput } from "@/lib/format";
import {
  addDiscount,
  removeDiscount,
  changeDates,
  decideExtension,
  markNoShow,
  moneySent,
  previewDates,
  resendMessage,
  saveNotes,
  swapUnit,
} from "@/app/admin/(app)/bookings/counter-actions";

type R = { ok: true } | { ok: false; error: string };

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<R>, after?: () => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) return setError(r.error);
      after?.();
      router.refresh();
    });
  const err = error && (
    <p role="alert" className="font-medium text-danger">
      {error}
    </p>
  );
  /** The message goes when something in the form is changed, and when the form is closed. */
  const clear = () => setError(null);
  return { pending, run, err, clear };
}

export function MoneySentButton({ code, paymentId, label }: { code: string; paymentId: string; label: string }) {
  const { pending, run, err } = useRun();
  return (
    <div className="flex flex-col gap-1">
      <Button variant="secondary" loading={pending} onClick={() => run(() => moneySent(code, paymentId))}>
        {label}
      </Button>
      {err}
    </div>
  );
}

export function ExtensionDecision({ code, requestId }: { code: string; requestId: string }) {
  const { extra: x, reasons } = useMessages().admin;
  const { pending, run, err, clear } = useRun();
  const [declining, setDeclining] = useState(false);
  const [why, setWhy] = useState("");
  const router = useRouter();
  const told = (done: string) => router.replace(`/admin/bookings/${code}?done=${done}`);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {/* Outlined once Decline is open, so only the answer being given stands out. */}
        <Button variant={declining ? "secondary" : "primary"} loading={pending && !declining} onClick={() => run(() => decideExtension(code, requestId, true, ""), () => told("extended"))}>
          {x.approve}
        </Button>
        <Button variant="secondary" onClick={() => setDeclining(!declining)}>
          {x.decline}
        </Button>
      </div>
      {declining && (
        <div className="flex flex-col gap-2">
          <ReasonField label={x.declineReason} reasons={reasons.noExtension} value={why} onChange={(v) => { setWhy(v); clear(); }} />
          <Button variant="danger" className="self-start" loading={pending} onClick={() => run(() => decideExtension(code, requestId, false, why), () => told("notextended"))}>
            {x.decline}
          </Button>
        </div>
      )}
      {err}
    </div>
  );
}

export function SwapUnit({ code, itemId, options }: { code: string; itemId: string; options: { id: string; label: string }[] }) {
  const x = useMessages().admin.extra;
  const back = useMessages().admin.counter.back;
  const { pending, run, err } = useRun();
  const [open, setOpen, box] = useOneOpen();
  const [to, setTo] = useState(options[0]?.id ?? "");
  if (!options.length) return <p className="flex min-h-11 items-center text-sm text-muted">{x.noOtherUnit}</p>;
  // Closed until asked for, so nobody swaps a unit by accident.
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-11 items-center self-start text-sm font-medium underline underline-offset-4">
        {x.swap}
      </button>
    );
  return (
    <div ref={box} className="flex w-full scroll-my-36 flex-col gap-2 sm:flex-row sm:items-end">
      {/* The list takes the spare width and cuts long names short; the button keeps its one line. */}
      <div className="min-w-0 flex-1">
        <SelectField label={x.swapTo} value={to} onChange={(e) => setTo(e.currentTarget.value)}>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="flex gap-2">
        <Button className="shrink-0 whitespace-nowrap" loading={pending} onClick={() => run(() => swapUnit(code, itemId, to), () => setOpen(false))}>
          {x.swap}
        </Button>
        <Button variant="secondary" disabled={pending} onClick={() => setOpen(false)}>
          {back}
        </Button>
      </div>
      {err}
    </div>
  );
}

export function NotesForm({ code, notes }: { code: string; notes: string }) {
  const x = useMessages().admin.extra;
  const { pending, run, err } = useRun();
  const [v, setV] = useState(notes);
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1.5">
        <span className="font-semibold">{x.notes}</span>
        <span className="text-sm text-muted">{x.notesHint}</span>
        <textarea rows={3} className={cn(inputClass, "py-2")} value={v} onChange={(e) => setV(e.currentTarget.value)} />
      </label>
      <Button className="self-start" disabled={v === notes} loading={pending} onClick={() => run(() => saveNotes(code, v))}>
        {x.saveNotes}
      </Button>
      {err}
    </div>
  );
}

export function DatesForm({ code, pickup, ret, pickupLocked }: { code: string; pickup: string; ret: string; pickupLocked: boolean }) {
  const t = useMessages().admin;
  const x = t.extra;
  const { pending, run, err, clear } = useRun();
  const [open, setOpen, box] = useOneOpen();
  const [p, setP] = useState(pickup);
  const [r, setR] = useState(ret);
  const [why, setWhy] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const check = async (np: string, nr: string) => {
    clear();
    const res = await previewDates(code, np, nr);
    setPreview(res.ok ? `${fill(x.newFee, { fee: res.fee })}${res.clash ? ` · ${fill(t.calendar.clash, { what: res.clash })}` : ""}` : res.error);
  };
  if (!open)
    return (
      <Button variant="secondary" className="whitespace-nowrap max-sm:flex-1 max-sm:px-2" onClick={() => setOpen(true)}>
        {x.changeDates}
      </Button>
    );
  return (
    <div ref={box} className="flex w-full scroll-my-36 flex-col gap-3 rounded-card border border-ink p-3">
      {pickupLocked ? (
        <DateTimeField label={x.newReturn} value={r} min={p.slice(0, 10)} onChange={(v) => { setR(v); check(p, v); }} />
      ) : (
        <DateTimeRangeField label={x.changeDates} from={p} to={r} min={colomboLocalInput(new Date()).slice(0, 10)} fromTimeLabel={x.newPickup} untilTimeLabel={x.newReturn} onChange={(np, nr) => { setP(np); setR(nr); check(np, nr); }} />
      )}
      {preview && <p className="font-medium">{preview}</p>}
      <ReasonField label={x.discountReason} reasons={t.reasons.changeDates} value={why} onChange={(v) => { setWhy(v); clear(); }} />
      <div className="flex flex-wrap gap-2">
        <Button loading={pending} onClick={() => run(() => changeDates(code, p, r, why), () => setOpen(false))}>
          {x.saveDates}
        </Button>
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() => {
            setOpen(false);
            clear();
          }}
        >
          {t.counter.back}
        </Button>
      </div>
      {err}
    </div>
  );
}

export function DiscountForm({ code }: { code: string }) {
  const { extra: x, reasons, counter: c } = useMessages().admin;
  const { pending, run, err, clear } = useRun();
  const [open, setOpen, box] = useOneOpen();
  const [amount, setAmount] = useState("");
  const [why, setWhy] = useState("");
  const close = () => {
    setOpen(false);
    setAmount("");
    setWhy("");
    clear();
  };
  if (!open)
    return (
      <Button variant="secondary" className="whitespace-nowrap max-sm:flex-1 max-sm:px-2" onClick={() => setOpen(true)}>
        {x.discount}
      </Button>
    );
  return (
    <div ref={box} className="flex w-full scroll-my-36 flex-col gap-3 rounded-card border border-ink p-3">
      <TextField label={x.discountAmount} inputMode="numeric" value={amount} onChange={(e) => { setAmount(e.currentTarget.value.replace(/\D/g, "")); clear(); }} />
      <ReasonField label={x.discountReason} reasons={reasons.discount} value={why} onChange={(v) => { setWhy(v); clear(); }} />
      <div className="flex flex-wrap gap-2">
        <Button loading={pending} onClick={() => run(() => addDiscount(code, Number(amount), why), close)}>
          {x.saveDiscount}
        </Button>
        <Button variant="secondary" disabled={pending} onClick={close}>
          {c.back}
        </Button>
      </div>
      {err}
    </div>
  );
}

/** The discount staff added, with a way to take it off. Asks once, because the price goes up. */
export function RemoveDiscount({ code, amount, reason, from, to }: { code: string; amount: string; reason: string | null; from: string; to: string }) {
  const { extra: x, counter: c } = useMessages().admin;
  const { pending, run, err } = useRun();
  const [asking, setAsking] = useOneOpen();
  return (
    <div className="flex w-full flex-col gap-2 border-t border-line pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-col">
          <span className="font-medium tabular">{fill(x.discountNow, { amount })}</span>
          {reason && <span className="text-sm text-muted">{reason}</span>}
        </span>
        {!asking && (
          <Button variant="secondary" onClick={() => setAsking(true)}>
            {x.removeDiscount}
          </Button>
        )}
      </div>
      {asking && (
        <>
          <p className="tabular">{fill(x.removeDiscountAsk, { from, to })}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" loading={pending} onClick={() => run(() => removeDiscount(code), () => setAsking(false))}>
              {x.removeDiscountYes}
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => setAsking(false)}>
              {c.back}
            </Button>
          </div>
        </>
      )}
      {err}
    </div>
  );
}

export function NoShowButton({ code }: { code: string }) {
  const { counter: c, reasons } = useMessages().admin;
  const { pending, run, err, clear } = useRun();
  const [open, setOpen, box] = useOneOpen();
  const [why, setWhy] = useState("");
  const close = () => {
    setOpen(false);
    setWhy("");
    clear();
  };
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-11 items-center self-start font-medium text-danger underline underline-offset-4">
        {c.noShow}
      </button>
    );
  return (
    <div ref={box} className="flex scroll-my-36 flex-col gap-2 rounded-card border border-ink p-3">
      <ReasonField label={c.lowerReason} reasons={reasons.noShow} value={why} onChange={(v) => { setWhy(v); clear(); }} />
      <div className="flex flex-wrap gap-2">
        <Button variant="danger" loading={pending} onClick={() => run(() => markNoShow(code, why))}>
          {c.noShowConfirm}
        </Button>
        <Button variant="secondary" disabled={pending} onClick={close}>
          {c.back}
        </Button>
      </div>
      {err}
    </div>
  );
}

export function ResendButton({ code, logId }: { code: string; logId: string }) {
  const x = useMessages().admin.extra;
  const { pending, run, err } = useRun();
  return (
    <span className="flex flex-col items-end gap-1">
      <Button variant="ghost" loading={pending} onClick={() => run(() => resendMessage(code, logId))}>
        {x.resend}
      </Button>
      {err}
    </span>
  );
}
