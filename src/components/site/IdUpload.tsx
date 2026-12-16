"use client";

import { useState, useTransition } from "react";
import { Camera, CircleCheck, ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { RadioCard } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { createClient } from "@/lib/supabase/browser";
import { idUploadLinks, recordId } from "@/app/(site)/checkout/actions";

type DocType = "nic" | "passport";
type Part = "front" | "back" | "selfie";

/** Shrinks a phone photo to at most 1600px JPEG (about 300 KB) for slow connections. Fixes rotation. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
  if (!blob) throw new Error("jpeg");
  return blob;
}

export function IdUpload({ code }: { code: string }) {
  const t = useMessages().checkout.verify;
  const [docType, setDocType] = useState<DocType>("nic");
  const [files, setFiles] = useState<Partial<Record<Part, { blob: Blob; preview: string }>>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const parts: Part[] = docType === "nic" ? ["front", "back", "selfie"] : ["front", "selfie"];
  const label = (p: Part) => (p === "front" ? (docType === "nic" ? t.front : t.passportPage) : p === "back" ? t.back : t.selfie);

  const pick = async (part: Part, file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const blob = await shrink(file);
      setFiles((f) => ({ ...f, [part]: { blob, preview: URL.createObjectURL(blob) } }));
    } catch {
      setError(t.notImage);
    }
  };

  const submit = () => {
    if (parts.some((p) => !files[p])) return setError(t.missing);
    setError(null);
    start(async () => {
      const links = await idUploadLinks(code, docType);
      if (!links.ok) return setError(t.failed);
      const storage = createClient().storage.from("identity");
      const paths: Record<string, string> = {};
      for (const u of links.uploads) {
        const f = files[u.part as Part];
        if (!f) continue;
        const { error: e } = await storage.uploadToSignedUrl(u.path, u.token, f.blob, { contentType: "image/jpeg" });
        if (e) return setError(t.failed);
        paths[u.part] = u.path;
      }
      const r = await recordId(code, docType, paths);
      if (r && !r.ok) setError(r.error);
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-medium">{t.docType}</legend>
        <RadioCard name="doc" value="nic" checked={docType === "nic"} onChange={() => setDocType("nic")} label={t.nic} />
        <RadioCard name="doc" value="passport" checked={docType === "passport"} onChange={() => setDocType("passport")} label={t.passport} />
      </fieldset>

      {parts.map((part) => {
        const f = files[part];
        return (
          <div key={part} className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3">
            <p className="flex items-center gap-2 font-medium">
              {f && <CircleCheck aria-hidden className="size-5 text-success" />}
              {label(part)}
            </p>
            {part === "selfie" && <p className="text-sm text-muted">{t.selfieHelp}</p>}
            {f && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={f.preview} alt="" className="max-h-48 w-auto self-start rounded border border-line object-contain" />
            )}
            <div className="grid grid-cols-2 gap-2">
              <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-card border border-ink px-3 font-semibold focus-within:outline-2 focus-within:outline-magenta">
                <Camera aria-hidden className="size-5" />
                {f ? t.retake : t.take}
                <input
                  type="file"
                  accept="image/*"
                  capture={part === "selfie" ? "user" : "environment"}
                  className="sr-only"
                  onChange={(e) => pick(part, e.target.files?.[0])}
                />
              </label>
              <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-card border border-line px-3 font-semibold focus-within:outline-2 focus-within:outline-magenta">
                <ImagePlus aria-hidden className="size-5" />
                {t.choose}
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(part, e.target.files?.[0])} />
              </label>
            </div>
          </div>
        );
      })}

      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
      <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-surface px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <Button size="lg" loading={pending} onClick={submit}>
          {pending ? t.uploading : t.continue}
        </Button>
      </div>
    </div>
  );
}
