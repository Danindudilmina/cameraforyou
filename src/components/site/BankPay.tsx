"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Upload } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { createClient } from "@/lib/supabase/browser";
import { confirmSlip, slipUploadLink } from "@/app/(site)/booking/actions";
import { LensSpinner } from "@/components/ui/LensSpinner";

type Row = { label: string; value: string; copy?: boolean };

/** Each detail has its own Copy button, because customers switch to their banking app. */
function CopyRow({ label, value, copy }: Row) {
  const t = useMessages().booking;
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line py-2 last:border-0">
      <div className="min-w-0">
        <p className="text-sm text-muted">{label}</p>
        <p className="font-semibold break-words tabular">{value}</p>
      </div>
      {copy && (
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {}
          }}
          aria-label={fill(t.copyLabel, { what: label })}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-card border border-line px-3 text-sm font-medium hover:bg-off-white"
        >
          {copied ? <Check aria-hidden className="size-4 text-success" /> : <Copy aria-hidden className="size-4" />}
          <span aria-live="polite">{copied ? t.copied : t.copy}</span>
        </button>
      )}
    </div>
  );
}

async function shrinkImage(file: File): Promise<Blob> {
  if (file.type === "application/pdf") return file;
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
  if (!blob) throw new Error("jpeg");
  return blob;
}

export function BankPay({ code, k, rows }: { code: string; k: string | null; rows: Row[] }) {
  const t = useMessages().booking;
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const upload = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    start(async () => {
      try {
        const blob = await shrinkImage(file);
        const type = blob.type || "image/jpeg";
        const link = await slipUploadLink(code, k, type);
        if (!link.ok) throw new Error("link");
        const { error: e } = await createClient().storage.from("slips").uploadToSignedUrl(link.path, link.token, blob, { contentType: type });
        if (e) throw e;
        const r = await confirmSlip(code, k, link.path);
        if (!r.ok) throw new Error("record");
        router.refresh();
      } catch {
        setError(t.slipFailed);
      }
    });
  };

  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4" aria-labelledby="bank-title">
      <h2 id="bank-title" className="text-xl font-bold">
        {t.bankTitle}
      </h2>
      <p className="text-sm">{t.bankIntro}</p>
      <div>
        {rows.map((r) => (
          <CopyRow key={r.label} {...r} />
        ))}
      </div>
      <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-card bg-magenta px-4 font-semibold text-white focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-magenta hover:bg-magenta-dark">
        {pending ? <LensSpinner size={20} className="text-white" /> : <Upload aria-hidden className="size-5" />}
        {t.slipUpload}
        <input type="file" accept="image/*,application/pdf" className="sr-only" disabled={pending} onChange={(e) => upload(e.target.files?.[0])} />
      </label>
      <p className="text-sm text-muted">{t.slipHelp}</p>
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
