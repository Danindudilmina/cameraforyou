"use client";

import { createClient } from "@/lib/supabase/browser";
import { addProductImage } from "@/app/admin/(app)/gear/actions";
import { newId } from "@/lib/new-id";
import { FRAME, findSubject, placeInFrame, rgbCss } from "@/lib/photo-frame";

/* Gear photos: the browser resizes them to WebP at three widths and uploads straight to storage. */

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

/**
 * Auto-framing (see lib/photo-frame.ts): finds the gear on a plain background and redraws the photo
 * so the gear is centred and the same size in a 4:3 frame. Returns the photo unchanged when it can't.
 */
export async function autoFrame(file: File): Promise<{ file: File; framed: boolean; reason?: "busy" | "empty" | "full" }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    // Look at a small copy: quick, and dust or texture matters less.
    const k = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
    const sw = Math.max(1, Math.round(bitmap.width * k));
    const sh = Math.max(1, Math.round(bitmap.height * k));
    const small = document.createElement("canvas");
    small.width = sw;
    small.height = sh;
    const sctx = small.getContext("2d", { willReadFrequently: true })!;
    sctx.drawImage(bitmap, 0, 0, sw, sh);
    const found = findSubject(sctx.getImageData(0, 0, sw, sh).data, sw, sh);
    if (!found.ok) return { file, framed: false, reason: found.reason };

    const box = { x: found.box.x / k, y: found.box.y / k, w: found.box.w / k, h: found.box.h / k };
    const { scale, dx, dy } = placeInFrame(box);
    const out = document.createElement("canvas");
    out.width = FRAME.width;
    out.height = FRAME.height;
    const ctx = out.getContext("2d")!;
    ctx.fillStyle = rgbCss(found.bg); // the photo's own background colour, so the edges blend
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, dx, dy, bitmap.width * scale, bitmap.height * scale);
    const blob = await new Promise<Blob | null>((r) => out.toBlob(r, "image/webp", 0.92));
    if (!blob) return { file, framed: false };
    return { file: new File([blob], file.name.replace(/\.\w+$/, "") + "-framed.webp", { type: "image/webp" }), framed: true };
  } finally {
    bitmap.close();
  }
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
export async function uploadProductPhoto(productId: string, file: File, alt: string): Promise<string> {
  const prepared = await resize(file).catch(() => {
    throw new Error("notImage");
  });
  const supabase = createClient();
  const base = `products/${productId}/${newId()}`;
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
  if (!r.ok || !r.data) throw new Error(r.ok ? "no id" : r.error);
  return r.data.id;
}

