"use client";

import { createClient } from "@/lib/supabase/browser";
import { addProductImage } from "@/app/admin/(app)/gear/actions";
import { newId } from "@/lib/new-id";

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

