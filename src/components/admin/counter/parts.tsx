"use client";

import { BackBar } from "@/components/admin/BackBar";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Camera, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ProgressLenses } from "@/components/booking/LensRing";
import { useMessages } from "@/i18n/client";
import { plural } from "@/i18n/fill";
import { createClient } from "@/lib/supabase/browser";
import { photoStore, shrinkPhoto } from "@/lib/client/photo-store";
import { counterUploadLink } from "@/app/admin/(app)/bookings/counter-actions";
import { newId } from "@/lib/new-id";

export type Shot = { key: string; itemId: string | null; path: string | null };

/** Uploads one blob kept on the phone. Returns the stored path, or null if it failed (kept for retry). */
export async function uploadKept(code: string, kind: "pickup" | "return", target: "photo" | "signature", key: string): Promise<string | null> {
  try {
    const blob = await photoStore.get(key);
    if (!blob) return null;
    const link = await counterUploadLink(code, kind, target);
    if (!link) return null;
    const { error } = await createClient().storage.from(link.bucket).uploadToSignedUrl(link.path, link.token, blob, { contentType: target === "photo" ? "image/jpeg" : "image/png" });
    return error ? null : link.path;
  } catch {
    return null;
  }
}

function Thumb({ k, onRemove, pending }: { k: string; onRemove: () => void; pending: boolean }) {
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
      <button type="button" onClick={onRemove} aria-label="Remove photo" className="absolute top-0 right-0 flex size-11 items-start justify-end p-1">
        <span className="flex size-6 items-center justify-center rounded-full bg-black/70 text-white">
          <X aria-hidden className="size-4" />
        </span>
      </button>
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
}: {
  code: string;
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
      <div className="flex items-center justify-between gap-2">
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
}) {
  const t = useMessages();
  const c = t.admin.counter;
  return (
    <div className="flex flex-col gap-4 pb-24 md:gap-5 md:pb-0">
      <BackBar href={`/admin/bookings/${code}`} label={code} />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold md:text-3xl">
          {title} <span className="tracking-wide text-muted">{code}</span>
        </h1>
        <p className="text-sm text-muted">{c.savedOnPhone}</p>
      </div>
      <ProgressLenses
        steps={steps.map((s) => ({ key: s, label: c.steps[s] }))}
        current={current}
        labels={{ nav: t.progress.label, done: t.progress.done, current: t.progress.current, stepOf: `${current + 1} / ${steps.length}` }}
      />
      <div className="flex flex-col gap-4">{children}</div>
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] md:static md:border-0 md:bg-transparent md:p-0">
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
