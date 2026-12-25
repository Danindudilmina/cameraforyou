"use client";

import { BackBar } from "@/components/admin/BackBar";
import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Camera, CircleAlert, RotateCcw, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button, buttonClass } from "@/components/ui/Button";
import { ProgressLenses } from "@/components/booking/LensRing";
import { useMessages } from "@/i18n/client";
import { plural } from "@/i18n/fill";
import { formatRs } from "@/lib/format";
import { createClient } from "@/lib/supabase/browser";
import { photoStore, shrinkPhoto } from "@/lib/client/photo-store";
import { counterUploadLink } from "@/app/admin/(app)/bookings/counter-actions";
import { newId } from "@/lib/new-id";

export type Shot = { key: string; itemId: string | null; path: string | null };

/** Uploads one blob kept on the phone. Returns the stored path, or null if it failed (kept for retry). */
export async function uploadKept(code: string, kind: "pickup" | "return", target: "photo" | "signature" | "slip", key: string): Promise<string | null> {
  try {
    const blob = await photoStore.get(key);
    if (!blob) return null;
    const link = await counterUploadLink(code, kind, target);
    if (!link) return null;
    const { error } = await createClient().storage.from(link.bucket).uploadToSignedUrl(link.path, link.token, blob, { contentType: target === "signature" ? "image/png" : "image/jpeg" });
    return error ? null : link.path;
  } catch {
    return null;
  }
}

/** The small cross on the corner of a photo. The parent is `relative`. */
export function RemoveCross({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} className="absolute top-0 right-0 flex size-11 items-start justify-end p-1">
      <span className="flex size-6 items-center justify-center rounded-full bg-black/70 text-white">
        <X aria-hidden className="size-4" />
      </span>
    </button>
  );
}

function Thumb({ k, onRemove, pending }: { k: string; onRemove: () => void; pending: boolean }) {
  const c = useMessages().admin.counter;
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    photoStore.get(k).then((b) => {
      if (b) {
        u = URL.createObjectURL(b);
        setUrl(u);
      }
    });
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [k]);
  return (
    <div className="relative size-24 overflow-hidden rounded border border-line bg-off-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt="" className="size-full object-cover" />}
      {pending && <span className="absolute inset-x-0 bottom-0 bg-black/60 px-1 text-center text-xs text-white">…</span>}
      <RemoveCross label={c.photoRemove} onClick={onRemove} />
    </div>
  );
}

/** Photos for one item (or the whole handover): camera on phones, kept on the phone until uploaded. */
export function PhotoTaker({
  code,
  kind,
  itemId,
  label,
  shots,
  onChange,
  countBeside = false,
}: {
  code: string;
  /** The photo count right after the label, where the label heads a column. */
  countBeside?: boolean;
  kind: "pickup" | "return";
  itemId: string | null;
  label: string;
  shots: Shot[];
  onChange: (fn: (prev: Shot[]) => Shot[]) => void;
}) {
  const c = useMessages().admin.counter;
  const input = useRef<HTMLInputElement>(null);
  const mine = shots.filter((s) => s.itemId === itemId);

  const add = async (files: FileList | null) => {
    for (const f of Array.from(files ?? [])) {
      const key = `${code}-${kind}-${newId()}`;
      try {
        await photoStore.put(key, await shrinkPhoto(f));
      } catch {
        continue;
      }
      onChange((prev) => [...prev, { key, itemId, path: null }]);
      uploadKept(code, kind, "photo", key).then((path) => {
        if (path) onChange((prev) => prev.map((s) => (s.key === key ? { ...s, path } : s)));
      });
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className={cn("flex items-baseline gap-2", !countBeside && "justify-between")}>
        <span className="font-semibold">{label}</span>
        <span className="text-sm text-muted">{plural(c.photoCount, mine.length).replace("{n}", String(mine.length))}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {mine.map((s) => (
          <Thumb
            key={s.key}
            k={s.key}
            pending={!s.path}
            onRemove={() => {
              photoStore.remove(s.key);
              onChange((prev) => prev.filter((x) => x.key !== s.key));
            }}
          />
        ))}
        <button type="button" onClick={() => input.current?.click()} className="flex size-24 flex-col items-center justify-center gap-1 rounded border border-dashed border-ink text-sm font-medium">
          <Camera aria-hidden className="size-6" />
          {c.addPhoto}
        </button>
      </div>
      <input ref={input} type="file" accept="image/*" capture="environment" multiple className="sr-only" tabIndex={-1} onChange={(e) => add(e.currentTarget.files).then(() => input.current && (input.current.value = ""))} />
    </div>
  );
}

/** One photo of a bank transfer (the customer's phone or a paper slip). Always optional. */
export function SlipPhoto({ code, kind, slip, onChange }: { code: string; kind: "pickup" | "return"; slip: Shot | null; onChange: (fn: (prev: Shot | null) => Shot | null) => void }) {
  const c = useMessages().admin.counter;
  const [bad, setBad] = useState(false);
  const take = async (file: File | undefined) => {
    if (!file) return;
    setBad(false);
    const key = `${code}-slip-${newId()}`;
    try {
      await photoStore.put(key, await shrinkPhoto(file));
    } catch {
      return setBad(true);
    }
    if (slip) void photoStore.remove(slip.key);
    onChange(() => ({ key, itemId: null, path: null }));
    const path = await uploadKept(code, kind, "slip", key);
    if (path) onChange((prev) => (prev?.key === key ? { ...prev, path } : prev));
  };
  return (
    <div className="flex flex-col gap-2">
      {slip ? (
        <Thumb
          key={slip.key}
          k={slip.key}
          pending={!slip.path}
          onRemove={() => {
            void photoStore.remove(slip.key);
            onChange(() => null);
          }}
        />
      ) : (
        <label className={buttonClass("secondary", "md", "cursor-pointer self-start has-focus-visible:outline-2 has-focus-visible:outline-magenta")}>
          <Camera aria-hidden className="size-5" />
          {c.slipPhoto}
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void take(e.currentTarget.files?.[0])} />
        </label>
      )}
      {bad && (
        <p role="alert" className="font-medium text-danger">
          {c.idPhotoBad}
        </p>
      )}
    </div>
  );
}

export type BankAccount = { bank: string; branch: string; name: string; number: string };

/** Paid by bank transfer at the counter: the shop's account, a reminder to check it, and an optional slip photo. */
export function BankTransfer({ code, kind, amount, bank, check, slip, onSlip }: { code: string; kind: "pickup" | "return"; amount: number; bank: BankAccount | null; check: string; slip: Shot | null; onSlip: (fn: (prev: Shot | null) => Shot | null) => void }) {
  const all = useMessages();
  const c = all.admin.counter;
  const bt = all.booking;
  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <h2 className="font-semibold">{c.bankTitle}</h2>
      {bank ? (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1">
          {[
            [bt.amount, formatRs(amount)],
            [bt.accountNumber, bank.number],
            [bt.accountName, bank.name],
            [bt.bankName, bank.bank],
            [bt.bankBranch, bank.branch],
            [bt.reference, code],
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
        {check}
      </p>
      <div className="flex flex-col gap-1.5">
        <span className="font-medium">
          {c.slipPhotoLabel} <span className="font-normal text-muted">({all.fields.optional})</span>
        </span>
        <SlipPhoto code={code} kind={kind} slip={slip} onChange={onSlip} />
      </div>
    </section>
  );
}

/** Finger or mouse signature, saved as a PNG on the phone. */
export function SignaturePad({ storeKey, onSigned, signed }: { storeKey: string; onSigned: (ok: boolean) => void; signed: boolean }) {
  const c = useMessages().admin.counter;
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const dirty = useRef(false);

  useEffect(() => {
    const el = canvas.current!;
    const ratio = window.devicePixelRatio || 1;
    el.width = el.clientWidth * ratio;
    el.height = el.clientHeight * ratio;
    const ctx = el.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#141414";
  }, []);

  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const save = () => {
    if (!dirty.current) return;
    canvas.current!.toBlob(async (b) => {
      if (!b) return;
      await photoStore.put(storeKey, b);
      onSigned(true);
    }, "image/png");
  };
  const clear = () => {
    const el = canvas.current!;
    el.getContext("2d")!.clearRect(0, 0, el.width, el.height);
    dirty.current = false;
    photoStore.remove(storeKey);
    onSigned(false);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="font-semibold">{c.signHere}</span>
        {signed && <span className="text-sm font-semibold text-success">{c.signed}</span>}
      </div>
      <canvas
        ref={canvas}
        className="h-48 w-full touch-none rounded-card border-2 border-ink bg-white"
        onPointerDown={(e) => {
          drawing.current = true;
          canvas.current!.setPointerCapture(e.pointerId);
          const ctx = canvas.current!.getContext("2d")!;
          const p = pos(e);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + 0.1, p.y + 0.1);
          ctx.stroke();
          dirty.current = true;
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = canvas.current!.getContext("2d")!;
          const p = pos(e);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }}
        onPointerUp={() => {
          drawing.current = false;
          save();
        }}
        onPointerCancel={() => {
          drawing.current = false;
        }}
      />
      <Button variant="secondary" onClick={clear} className="self-start">
        <RotateCcw aria-hidden className="size-5" />
        {c.clear}
      </Button>
    </div>
  );
}

export type Summary = { customer: string; place: string; pickup: string; ret: string; items: string[]; money: { label: string; value: string; strong?: boolean }[] };

/** Computers: the booking's facts beside the step, so nobody goes back to look them up. */
function SummaryCard({ s }: { s: Summary }) {
  const t = useMessages();
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex flex-col">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
  return (
    <aside aria-label={t.admin.counter.summary} className="hidden self-start rounded-card border border-line bg-surface p-4 md:sticky md:top-30 md:block">
      <h2 className="mb-3 font-semibold">{t.admin.counter.summary}</h2>
      <dl className="flex flex-col gap-3 tabular">
        {row(t.admin.bookings.customer, s.customer)}
        {row(t.calendar.pickup, s.pickup)}
        {row(t.calendar.return, s.ret)}
        {row(t.admin.bookings.columns.place, s.place)}
        {row(
          t.admin.gear.title,
          <ul>
            {s.items.map((i, n) => (
              <li key={n}>{i}</li>
            ))}
          </ul>,
        )}
        <div className="flex flex-col gap-1 border-t border-line pt-3">
          {s.money.map((m) => (
            <div key={m.label} className="flex justify-between gap-3">
              <dt>{m.label}</dt>
              <dd className={m.strong ? "font-bold text-warning" : "font-medium"}>{m.value}</dd>
            </div>
          ))}
        </div>
      </dl>
    </aside>
  );
}

/** Step frame: progress at the top, Back and the main action at the bottom (one main button). */
export function WizardFrame({
  title,
  code,
  steps,
  current,
  children,
  back,
  next,
  nextLabel,
  busy,
  error,
  note,
  summary,
}: {
  title: string;
  code: string;
  steps: string[];
  current: number;
  children: React.ReactNode;
  back: (() => void) | null;
  next: () => void;
  nextLabel: string;
  busy?: boolean;
  error?: string | null;
  /** One short line above the buttons on phones, always in view ("1 of 3 scanned"). */
  note?: string;
  summary?: Summary;
}) {
  const t = useMessages();
  const c = t.admin.counter;
  return (
    <div className="flex flex-col gap-4 pb-32 md:gap-6 md:pb-0">
      <BackBar href={`/admin/bookings/${code}`} label={code} />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold md:text-3xl">
          {title} <span className="tracking-wide text-muted">{code}</span>
        </h1>
        {/* Said once, on the first step: later steps need the room. */}
        {current === 0 && <p className="text-sm text-muted">{c.savedOnPhone}</p>}
      </div>
      <ProgressLenses
        steps={steps.map((s) => ({ key: s, label: c.steps[s] }))}
        current={current}
        labels={{ nav: t.progress.label, done: t.progress.done, current: t.progress.current, stepOf: `${current + 1} / ${steps.length}` }}
      />
      <div className={cn(summary && "md:grid md:grid-cols-[minmax(0,1fr)_320px] md:gap-6")}>
        <div className="flex min-w-0 flex-col gap-4">
          {children}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface px-4 pt-2 pb-[max(8px,var(--safe-bottom))] md:static md:border-0 md:bg-transparent md:p-0">
        {/* Why it did not go on: beside the button that was tapped, so it is always in view. */}
        {error && (
          <p role="alert" className="mb-2 flex items-start gap-2 font-medium text-danger">
            <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
            {error}
          </p>
        )}
        {note && !error && <p className="mb-1.5 text-sm font-semibold tabular md:hidden">{note}</p>}
        <div className="mx-auto flex w-full max-w-content items-center gap-3">
          {back && (
            <Button variant="secondary" onClick={back} className="min-h-13 flex-1">
              {c.back}
            </Button>
          )}
          <Button size="lg" onClick={next} loading={busy} className="flex-[2]">
            {nextLabel}
          </Button>
        </div>
      </div>
        </div>
        {summary && <SummaryCard s={summary} />}
      </div>
    </div>
  );
}

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

/** Whether the phone has a connection right now. */
export function useOnline() {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}
