"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { useModalDialog } from "@/components/ui/useModalDialog";
import type { ProductImage } from "@/lib/catalogue/data";

/** Swipe or use the arrow buttons. Tap a photo to see it full screen (pinch to zoom). */
export function ProductGallery({ images, name, demo }: { images: ProductImage[]; name: string; demo?: string }) {
  const t = useMessages();
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useModalDialog(dialog, zoom !== null, () => setZoom(null));

  const go = (i: number) => {
    const el = track.current;
    if (!el) return;
    const next = Math.max(0, Math.min(images.length - 1, i));
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  };

  if (images.length === 0) {
    return (
      <div className="relative flex aspect-[16/9] items-center md:aspect-[4/3] justify-center rounded-card border border-line bg-off-white p-6 text-center">
        <span className="font-heading text-xl font-bold text-muted">{name}</span>
        {demo && <span className="absolute top-3 left-3 rounded bg-ink px-1.5 py-0.5 text-xs font-bold text-surface">{demo}</span>}
      </div>
    );
  }

  return (
    <div className="relative">
      <ul
        ref={track}
        className="no-scrollbar flex aspect-[16/9] snap-x md:aspect-[4/3] snap-mandatory overflow-x-auto rounded-card border border-line bg-off-white"
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      >
        {images.map((img, i) => (
          <li key={img.src} className="h-full w-full shrink-0 snap-center">
            <button type="button" className="h-full w-full" onClick={() => setZoom(i)} aria-label={`${t.product.zoom}: ${img.alt}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img.src}
                srcSet={img.srcSet}
                sizes="(min-width: 1024px) 600px, 100vw"
                width={img.width}
                height={img.height}
                alt={img.alt}
                className="h-full w-full bg-white object-contain"
                loading={i === 0 ? "eager" : "lazy"}
                fetchPriority={i === 0 ? "high" : undefined}
              />
            </button>
          </li>
        ))}
      </ul>
      {demo && <span className="pointer-events-none absolute top-3 left-3 rounded bg-ink px-1.5 py-0.5 text-xs font-bold text-surface">{demo}</span>}
      <span className="pointer-events-none absolute right-3 bottom-3 flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-sm text-white tabular">
        <Maximize2 aria-hidden className="size-3.5" />
        {images.length > 1 && fill(t.product.photoCount, { n: index + 1, total: images.length })}
      </span>
      {images.length > 1 && (
        <div className="absolute inset-y-0 right-0 left-0 flex items-center justify-between px-2 pointer-events-none">
          <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label={t.product.prevPhoto} className="pointer-events-auto flex size-11 items-center justify-center rounded-full border border-line bg-surface disabled:opacity-0">
            <ChevronLeft aria-hidden className="size-5" />
          </button>
          <button type="button" onClick={() => go(index + 1)} disabled={index === images.length - 1} aria-label={t.product.nextPhoto} className="pointer-events-auto flex size-11 items-center justify-center rounded-full border border-line bg-surface disabled:opacity-0">
            <ChevronRight aria-hidden className="size-5" />
          </button>
        </div>
      )}
      <dialog
        ref={dialog}
        aria-label={name}
        onCancel={(e) => {
          e.preventDefault();
          setZoom(null);
        }}
        className="m-0 h-dvh max-h-none w-full max-w-none bg-black p-0 backdrop:bg-black"
      >
        {zoom !== null && (
          <div className="flex h-full flex-col">
            <div className="flex justify-end p-2 pt-[max(8px,env(safe-area-inset-top))]">
              <button type="button" onClick={() => setZoom(null)} className="flex size-11 items-center justify-center rounded-card text-white" aria-label={t.common.close}>
                <X aria-hidden className="size-6" />
              </button>
            </div>
            <div className="flex-1 overflow-auto [touch-action:pinch-zoom_pan-x_pan-y]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={images[zoom].srcSet.split(", ").at(-1)!.split(" ")[0]} alt={images[zoom].alt} className="mx-auto h-full w-full bg-white object-contain" />
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
