"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Checkbox, inputClass } from "@/components/ui/Field";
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
  slip: { amount: string; url: string | null; isPdf: boolean } | null;
};

export function BookingDecisions({ code, status, isOwner, id, idVerified, slip }: Props) {
  const a = useMessages().admin.bookings;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<null | "reject" | "rejectSlip" | "cancel">(null);
  const [why, setWhy] = useState("");
  const [idProblem, setIdProblem] = useState(false);

  // The gear could not be reserved, so staff must decide. Any other slip already counts as paid.
  const waiting = status === "payment_review";

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) return setError(r.error ?? "");
      setMode(null);
      setWhy("");
      router.refresh();
    });
  };

  const reasonBox = (label: string, confirm: string, onConfirm: () => void, extra?: React.ReactNode) => (
    <div className="flex flex-col gap-2 rounded-card border border-ink p-3">
      <label className="flex flex-col gap-1">
        <span className="font-medium">{label}</span>
        <textarea rows={3} className={cn(inputClass, "py-2")} value={why} onChange={(e) => setWhy(e.target.value)} />
      </label>
      {extra}
      <div className="flex flex-wrap gap-2">
        <Button variant="danger" loading={pending} onClick={onConfirm}>
          {confirm}
        </Button>
        <Button variant="secondary" onClick={() => setMode(null)}>
          ✕
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      {status === "awaiting_review" && isOwner && (
        <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
          <h2 className="text-xl font-bold">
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
          <Button size="lg" loading={pending && mode === null} onClick={() => run(() => approveId(code))}>
            {a.approveId}
          </Button>
          {mode === "reject" ? (
            reasonBox(a.rejectReason, a.rejectConfirm, () => run(() => rejectBooking(code, why, idProblem)), <Checkbox label={a.rejectIdProblem} checked={idProblem} onChange={(e) => setIdProblem(e.target.checked)} />)
          ) : (
            <Button variant="secondary" onClick={() => setMode("reject")}>
              {a.reject}
            </Button>
          )}
        </section>
      )}

      {slip && (
        <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
          <h2 className="text-xl font-bold">{a.slipTitle}</h2>
          <p>{fill(a.slipFor, { amount: slip.amount })}</p>
          <p className="text-muted">{waiting ? a.slipWaiting : status === "cancelled" ? a.slipCancelled : a.slipPaid}</p>
          {slip.url &&
            (waiting && !slip.isPdf ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={slip.url} alt={a.slipTitle} className="w-full rounded border border-line bg-off-white object-contain" referrerPolicy="no-referrer" />
            ) : (
              <a href={slip.url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center self-start font-medium underline underline-offset-4">
                {a.openSlip}
              </a>
            ))}
          {waiting && <p className="text-sm text-muted">{a.idNote}</p>}
          {waiting && (
            <Button size="lg" loading={pending && mode === null} onClick={() => run(() => approveSlip(code))}>
              {a.approveSlip}
            </Button>
          )}
          {mode === "rejectSlip" ? (
            reasonBox(status === "cancelled" ? a.rejectReasonPrivate : a.rejectReason, status === "cancelled" ? a.slipNoRefund : a.rejectSlipConfirm, () => run(() => rejectSlip(code, why)))
          ) : (
            <Button variant="secondary" className="self-start" onClick={() => setMode("rejectSlip")}>
              {a.rejectSlip}
            </Button>
          )}
        </section>
      )}

      {isOwner && ["awaiting_review", "awaiting_payment", "payment_review", "confirmed"].includes(status) &&
        (mode === "cancel" ? (
          reasonBox(a.cancelUsReason, a.cancelUsConfirm, () => run(() => cancelByUs(code, why)))
        ) : (
          <button type="button" onClick={() => setMode("cancel")} className="flex min-h-11 items-center self-start font-medium text-danger underline underline-offset-4">
            {a.cancelUs}
          </button>
        ))}

      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
