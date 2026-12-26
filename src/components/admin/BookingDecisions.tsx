"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, inputClass } from "@/components/ui/Field";
import { ReasonField } from "@/components/admin/ReasonField";
import { useOneOpen } from "@/components/admin/useOneOpen";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { approveId, approveSlip, cancelByUs, rejectBooking, rejectSlip } from "@/app/admin/(app)/bookings/actions";

type Props = {
  code: string;
  status: string;
  isOwner: boolean;
  id: { type: "nic" | "passport"; photos: { label: string; url: string }[] } | null;
  idVerified: boolean;
  /** Bank payments staff can open or mark "Money not found": uploaded slips and transfers at the counter. */
  slips: { id: string; amount: string; url: string | null; isPdf: boolean; atPickup: boolean }[];
  /** The slip still waits for a decision: its gear was not free. */
  slipWaits: boolean;
};

export function BookingDecisions({ code, status, isOwner, id, idVerified, slips, slipWaits }: Props) {
  const a = useMessages().admin.bookings;
  const { counter, reasons } = useMessages().admin;
  const back = counter.back;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<null | "reject" | { slip: string }>(null);
  const [why, setWhy] = useState("");
  const [idProblem, setIdProblem] = useState(false);

  // The gear could not be reserved (or the booking had ended), so staff must decide. Any other slip already counts as paid.
  const ended = slipWaits && status !== "payment_review";
  const waiting = slipWaits;
  const quiet = status === "cancelled" || ended;

  // The green message at the top of the page says what happened, as after a pickup.
  const run = (done: string, fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) return setError(r.error ?? "");
      setMode(null);
      setWhy("");
      router.replace(`/admin/bookings/${code}?done=${done}`);
    });
  };

  const reasonBox = (label: string, list: readonly string[], confirm: string, onConfirm: () => void, extra?: React.ReactNode) => (
    <div className="flex flex-col gap-2 rounded-card border border-ink p-3">
      <ReasonField multiline label={label} reasons={list} value={why} onChange={(v) => { setWhy(v); setError(null); }} />
      {extra}
      <div className="flex flex-wrap gap-2">
        <Button variant="danger" loading={pending} onClick={onConfirm}>
          {confirm}
        </Button>
        <Button variant="secondary" onClick={() => setMode(null)}>
          {back}
        </Button>
      </div>
    </div>
  );

  const review = status === "awaiting_review" && isOwner;
  if (!review && !slips.length) return null;

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      {review && (
        <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
          <h2 className="font-semibold">
            {a.idTitle}
            {id && <span className="font-normal text-muted"> · {a.idType[id.type]}</span>}
          </h2>
          {idVerified ? (
            <p>{a.idVerified}</p>
          ) : !id?.photos.length ? (
            <p className="text-muted">{a.idMissing}</p>
          ) : (
            <>
              <p className="text-sm text-muted">{a.idNote}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {id.photos.map((p) => (
                  <figure key={p.label} className="flex flex-col gap-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt={p.label} className="w-full rounded border border-line bg-off-white object-contain" referrerPolicy="no-referrer" />
                    <figcaption className="text-sm text-muted">{p.label}</figcaption>
                  </figure>
                ))}
              </div>
            </>
          )}
          <Button size="lg" loading={pending && mode === null} onClick={() => run("approved", () => approveId(code))}>
            {a.approveId}
          </Button>
          {mode === "reject" ? (
            reasonBox(a.rejectReason, reasons.notApproved, a.rejectConfirm, () => run("rejected", () => rejectBooking(code, why, idProblem)), <Checkbox label={a.rejectIdProblem} checked={idProblem} onChange={(e) => setIdProblem(e.target.checked)} />)
          ) : (
            <Button variant="secondary" onClick={() => setMode("reject")}>
              {a.reject}
            </Button>
          )}
        </section>
      )}

      {slips.map((slip) => {
        const picture = Boolean(waiting && slip.url && !slip.isPdf);
        const open = typeof mode === "object" && mode?.slip === slip.id;
        return (
        <section key={slip.id} className={cn("flex flex-col gap-3 rounded-card border border-line bg-surface p-4", picture && "md:grid md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:gap-6")}>
          {/* The picture sits beside the amount and the buttons; tap it to see it full size. */}
          {picture && (
            <a href={slip.url!} target="_blank" rel="noreferrer" aria-label={a.enlarge} className="max-md:order-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={slip.url!} alt={a.slipTitle} className="max-h-[420px] w-full rounded border border-line bg-off-white object-contain" referrerPolicy="no-referrer" />
            </a>
          )}
          <div className="flex min-w-0 flex-col gap-3 max-md:contents">
          <h2 className="font-semibold">{slip.atPickup ? a.transferTitle : a.slipTitle}</h2>
          <p>{fill(slip.atPickup ? (slip.url ? a.transferFor : a.transferNoPhoto) : a.slipFor, { amount: slip.amount })}</p>
          <p className="text-muted">{waiting ? a.slipWaiting : status === "cancelled" ? a.slipCancelled : slip.atPickup ? a.transferPaid : a.slipPaid}</p>
          {slip.url && (
            <a href={slip.url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center self-start font-medium underline underline-offset-4 max-md:order-2">
              {picture ? a.enlarge : a.openSlip}
            </a>
          )}
          {waiting && <p className="text-sm text-muted max-md:order-2">{a.idNote}</p>}
          {waiting && (
            <Button size="lg" className="max-md:order-3" loading={pending && mode === null} onClick={() => run("slip", () => approveSlip(code))}>
              {a.approveSlip}
            </Button>
          )}
          {open ? (
            <div className="max-md:order-3">{reasonBox(quiet ? a.rejectReasonPrivate : a.rejectReason, reasons.noMoney, ended ? a.rejectSlip : quiet ? a.slipNoRefund : a.rejectSlipConfirm, () => run("notfound", () => rejectSlip(code, slip.id, why)))}</div>
          ) : (
            <Button variant="secondary" className="self-start max-md:order-3" onClick={() => (setWhy(""), setMode({ slip: slip.id }))}>
              {a.rejectSlip}
            </Button>
          )}
          </div>
        </section>
        );
      })}

      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Cancel by the shop: last on the page, away from the everyday buttons. */
export function CancelByUs({ code, paid, refund }: { code: string; paid: boolean; /** What goes back, or null for nothing. */ refund: string | null }) {
  const a = useMessages().admin.bookings;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen, box] = useOneOpen();
  // A ready reason, or "other" with the staff member's own words.
  const [pick, setPick] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-11 items-center self-start font-medium text-danger underline underline-offset-4">
        {a.cancelUs}
      </button>
    );
  const confirm = () => {
    setError(null);
    if (!pick) return setError(a.cancelUsChoose);
    start(async () => {
      const r = await cancelByUs(code, pick === "other" ? why : pick);
      if (!r.ok) return setError(r.error);
      router.replace(`/admin/bookings/${code}?done=cancelled`);
    });
  };
  return (
    <div ref={box} className="flex scroll-my-36 flex-col gap-3 rounded-card border border-danger bg-surface p-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-medium">{a.cancelUsReason}</legend>
        <div className="flex flex-wrap gap-2">
          {[...a.cancelUsReasons.map((r) => ({ v: r, label: r })), { v: "other", label: a.cancelUsOther }].map(({ v, label }) => (
            <label
              key={v}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-2 rounded-card border px-3 font-medium has-focus-visible:outline-2 has-focus-visible:outline-magenta",
                pick === v ? "border-ink bg-ink text-surface" : "border-line bg-surface hover:border-ink",
              )}
            >
              <input
                type="radio"
                name="cancel-reason"
                className="sr-only"
                checked={pick === v}
                onChange={() => {
                  setPick(v);
                  setError(null);
                }}
              />
              {pick === v && <Check aria-hidden className="size-4 shrink-0" />}
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {pick === "other" && (
        <label className="flex flex-col gap-1">
          <span className="font-medium">{a.cancelUsWrite}</span>
          <textarea rows={3} autoFocus className={cn(inputClass, "py-2")} value={why} onChange={(e) => { setWhy(e.target.value); setError(null); }} />
        </label>
      )}
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="danger" loading={pending} onClick={confirm}>
          {refund ? fill(a.cancelUsConfirm, { amount: refund }) : paid ? a.cancelUsNoRefund : a.cancelUsPlain}
        </Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>
          {a.keepBooking}
        </Button>
      </div>
    </div>
  );
}
