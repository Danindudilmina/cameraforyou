"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Camera, ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/Field";
import { LensSpinner } from "@/components/ui/LensSpinner";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { createClient } from "@/lib/supabase/browser";
import { addProductImage, moveProductImage, removeProductImage, setImageAlt } from "@/app/admin/(app)/gear/actions";

export type AdminImage = { id: string; url: string; alt: string };

const WIDTHS = [1600, 960, 480] as const;

/** Decode with the photo's own rotation, then make WebP copies at three widths. */
async function resize(file: File): Promise<{ blobs: Blob[]; width: number; height: number }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, WIDTHS[0] / bitmap.width);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const blobs: Blob[] = [];
  for (const w of WIDTHS) {
    const cw = Math.min(w, width);
    const ch = Math.round((height * cw) / width);
    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, cw, ch);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.85));
    if (!blob || blob.type !== "image/webp") throw new Error("webp");
    blobs.push(blob);
  }
  bitmap.close();
  return { blobs, width, height };
}

async function withRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
  throw last;
}

/** Resize one photo, upload its three sizes and record it on the gear. Throws if it fails. */
export async function uploadProductPhoto(productId: string, file: File, alt: string): Promise<void> {
  const prepared = await resize(file).catch(() => {
    throw new Error("notImage");
  });
  const supabase = createClient();
  const base = `products/${productId}/${crypto.randomUUID()}`;
  const paths = [`${base}.webp`, `${base}-960.webp`, `${base}-480.webp`];
  for (let k = 0; k < paths.length; k++) {
    await withRetry(async () => {
      const { error: e } = await supabase.storage.from("product-images").upload(paths[k], prepared.blobs[k], {
        contentType: "image/webp",
        cacheControl: "31536000",
        upsert: false,
      });
      if (e) throw e;
    });
  }
  const r = await addProductImage({ productId, path: paths[0], width: prepared.width, height: prepared.height, alt });
  if (!r.ok) throw new Error(r.error);
}

export function PhotoManager({ productId, productName, images }: { productId: string; productName: string; images: AdminImage[] }) {
  const t = useMessages().admin.gear.photos;
  const router = useRouter();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ n: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    const list = [...files].slice(0, 12);
    for (let i = 0; i < list.length; i++) {
      setProgress({ n: i + 1, total: list.length });
      try {
        await uploadProductPhoto(productId, list[i], productName);
      } catch (e) {
        const reason = e instanceof Error ? e.message : "unknown";
        setError(reason === "notImage" ? t.notImage : fill(t.failed, { reason }));
      }
    }
    setProgress(null);
    if (camera.current) camera.current.value = "";
    if (gallery.current) gallery.current.value = "";
    router.refresh();
  };

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "");
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{t.intro}</p>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Button variant="secondary" onClick={() => camera.current?.click()} disabled={progress !== null}>
          <Camera aria-hidden className="size-5" />
          {t.take}
        </Button>
        <Button variant="secondary" onClick={() => gallery.current?.click()} disabled={progress !== null}>
          <ImagePlus aria-hidden className="size-5" />
          {t.choose}
        </Button>
        <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => upload(e.target.files)} />
        <input ref={gallery} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => upload(e.target.files)} />
      </div>
      {progress && (
        <p role="status" className="flex items-center gap-2 font-medium">
          <LensSpinner size={20} className="text-magenta" />
          {fill(t.uploading, { n: progress.n, total: progress.total })}
        </p>
      )}
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
      {images.length === 0 ? (
        <p className="text-muted">{t.none}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {images.map((img, i) => (
            <li key={img.id} className="flex flex-col gap-2 rounded-card border border-line p-3 sm:flex-row sm:items-start">
              <div className="flex gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt="" className="aspect-[4/3] w-28 shrink-0 rounded bg-off-white object-contain" />
                <div className="flex flex-col gap-1 sm:hidden">{i === 0 && <p className="text-sm text-muted">{t.first}</p>}</div>
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                {i === 0 && <p className="hidden text-sm text-muted sm:block">{t.first}</p>}
                <label className="flex flex-col gap-1">
                  <span className="text-sm font-medium">{t.alt}</span>
                  <input className={inputClass} defaultValue={img.alt} onBlur={(e) => e.target.value !== img.alt && act(() => setImageAlt(img.id, e.target.value))} />
                </label>
                <div className="flex gap-2">
                  <Button variant="secondary" aria-label={t.moveUp} disabled={i === 0 || pending} onClick={() => act(() => moveProductImage(img.id, -1))}>
                    <ArrowUp aria-hidden className="size-5" />
                  </Button>
                  <Button variant="secondary" aria-label={t.moveDown} disabled={i === images.length - 1 || pending} onClick={() => act(() => moveProductImage(img.id, 1))}>
                    <ArrowDown aria-hidden className="size-5" />
                  </Button>
                  <Button variant="danger" className="ml-auto" disabled={pending} onClick={() => act(() => removeProductImage(img.id))}>
                    <Trash2 aria-hidden className="size-5" />
                    {t.remove}
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
