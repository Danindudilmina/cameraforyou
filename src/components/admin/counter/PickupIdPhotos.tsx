"use client";

import { useState, useTransition } from "react";
import { Camera, CircleCheck } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { RadioCard } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { createClient } from "@/lib/supabase/browser";
import { shrinkPhoto } from "@/lib/client/photo-store";
import { PhotoTile, addTile } from "./parts";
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
      {/* Front on the left, back on the right. The same squares as every other pickup photo. */}
      <div className="flex gap-4">
        {parts.map((part) => (
          <div key={part} className="flex flex-col gap-1.5">
            <span className="font-medium">{label(part)}</span>
            {files[part] ? (
              <PhotoTile url={files[part].preview} label={label(part)} onRemove={() => remove(part)} disabled={pending} />
            ) : (
              <label className={cn(addTile, "cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-magenta")}>
                <Camera aria-hidden className="size-6" />
                {c.idPhotoTake}
                <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={pending} onChange={(e) => void pick(part, e.currentTarget.files?.[0])} />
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
      <Button variant="secondary" onClick={save} loading={pending} className="self-start">
        {c.idPhotoSave}
      </Button>
    </section>
  );
}
