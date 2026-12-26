"use client";

import { useState, useTransition } from "react";
import { Camera, CircleCheck } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button, buttonClass } from "@/components/ui/Button";
import { RadioCard } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { createClient } from "@/lib/supabase/browser";
import { shrinkPhoto } from "@/lib/client/photo-store";
import { RemoveCross } from "./parts";
import { pickupIdUploadLinks, recordPickupId } from "@/app/admin/(app)/bookings/id-actions";

type DocType = "nic" | "passport";
type Part = "front" | "back";

/**
 * Pickup, first step: photos of the customer's original NIC (front and back) or passport photo
 * page, taken by staff. A plain file input with "capture" opens the phone camera, and works on
 * any link (the live camera view needs https).
 */
export function PickupIdPhotos({ code, onSaved }: { code: string; onSaved: () => void }) {
  const c = useMessages().admin.counter;
  const [docType, setDocType] = useState<DocType>("nic");
  const [files, setFiles] = useState<Partial<Record<Part, { blob: Blob; preview: string }>>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const parts: Part[] = docType === "nic" ? ["front", "back"] : ["front"];
  const label = (part: Part) => (docType === "passport" ? c.idPhotoPassport : part === "front" ? c.idPhotoFront : c.idPhotoBack);

  const pick = async (part: Part, file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const blob = await shrinkPhoto(file);
      setFiles((f) => ({ ...f, [part]: { blob, preview: URL.createObjectURL(blob) } }));
    } catch {
      setError(c.idPhotoBad);
    }
  };

  const remove = (part: Part) => {
    setError(null);
    setFiles((f) => ({ ...f, [part]: undefined }));
  };

  const input = (part: Part) => (
    <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={pending} onChange={(e) => void pick(part, e.currentTarget.files?.[0])} />
  );
  const focusRing = "cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-magenta";

  const save = () => {
    if (parts.some((p) => !files[p])) return setError(c.idPhotoMissing);
    setError(null);
    start(async () => {
      const links = await pickupIdUploadLinks(code, docType);
      if (!links.ok) return setError(c.idPhotoFailed);
      const storage = createClient().storage.from("identity");
      const paths: Record<string, string> = {};
      for (const u of links.uploads) {
        const f = files[u.part as Part];
        if (!f) continue;
        const { error: e } = await storage.uploadToSignedUrl(u.path, u.token, f.blob, { contentType: "image/jpeg" });
        if (e) return setError(c.idPhotoFailed);
        paths[u.part] = u.path;
      }
      const r = await recordPickupId(code, docType, paths);
      if (!r.ok) return setError(c.idPhotoFailed);
      setSaved(true);
      onSaved();
    });
  };

  if (saved) {
    return (
      <p className="flex items-center gap-2 font-medium text-success">
        <CircleCheck aria-hidden className="size-5" />
        {c.idPhotoSaved}
      </p>
    );
  }

  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <h2 className="font-semibold">{c.idPhotoTitle}</h2>
      <div className="grid grid-cols-2 gap-2">
        {(["nic", "passport"] as const).map((d) => (
          <RadioCard key={d} name="id-type" label={d === "nic" ? c.idTypeNic : c.idTypePassport} checked={docType === d} onChange={() => (setDocType(d), setFiles({}), setError(null))} />
        ))}
      </div>
      {/* Front on the left, back on the right, on every width. */}
      <div className={cn("grid gap-3", parts.length > 1 ? "grid-cols-2" : "sm:grid-cols-2")}>
        {parts.map((part) => (
          <div key={part} className="flex min-w-0 flex-col gap-1.5">
            <span className="font-medium">{label(part)}</span>
            {files[part] ? (
              <>
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the photo just taken */}
                  <img src={files[part].preview} alt={label(part)} className="h-40 w-full rounded border border-line bg-off-white object-contain" />
                  <RemoveCross label={`${c.photoRemove}: ${label(part)}`} onClick={() => remove(part)} disabled={pending} />
                </div>
                <label className={buttonClass("secondary", "md", focusRing)}>
                  {/* No room for the icon beside the words on the smallest phones. */}
                  <Camera aria-hidden className="size-5 max-[389px]:hidden" />
                  {c.idPhotoRetake}
                  {input(part)}
                </label>
              </>
            ) : (
              <label className={cn("flex min-h-40 flex-1 flex-col items-center justify-center gap-1 rounded border border-dashed border-ink font-medium hover:bg-hover", focusRing)}>
                <Camera aria-hidden className="size-6" />
                {c.idPhotoTake}
                {input(part)}
              </label>
            )}
          </div>
        ))}
      </div>
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
      <Button onClick={save} disabled={parts.some((x) => !files[x])} loading={pending} className="self-start">
        {c.idPhotoSave}
      </Button>
    </section>
  );
}
