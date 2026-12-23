"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Camera, ChevronDown, ImagePlus, Plus, QrCode, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, inputClass } from "@/components/ui/Field";
import { DateField } from "@/components/ui/DatePickers";
import { addDays } from "@/lib/dates";
import { colomboDateKey } from "@/lib/format";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { newId } from "@/lib/new-id";
import { autoFrame } from "@/components/admin/photo-upload";
import { Select } from "@/components/ui/Select";

/*
 * Photos and units inside the one gear form. Nothing is saved here: the form's single Save button
 * saves the gear, then these changes (see ProductForm).
 */

export type PhotoItem = {
  key: string;
  id?: string;
  url: string;
  alt: string;
  originalAlt?: string;
  file?: File;
  remove?: boolean;
  /** New photos: auto-framing state. "framed": file is the framed copy; "asTaken": the original. */
  frame?: { state: "working" | "framed" | "asTaken" | "notPossible"; original: File; originalUrl: string; framed?: File; framedUrl?: string; reason?: "busy" | "empty" | "full" };
};

export const CONDITIONS = ["excellent", "good", "fair", "needs_repair", "retired"] as const;
export type UnitItem = {
  key: string;
  id?: string;
  serial: string;
  label: string;
  locationId: string;
  condition: (typeof CONDITIONS)[number];
  purchaseDate: string;
  purchaseCost: string;
  notes: string;
  active: boolean;
  isDemo?: boolean;
  remove?: boolean;
};

const noSubscribe = () => () => {};
/** Today in Colombo, read in the browser only (not while the page is prepared on the server). */
function useToday(): string | undefined {
  return useSyncExternalStore(noSubscribe, () => colomboDateKey(new Date()), () => undefined);
}

export function PhotosEditor({ photos, setPhotos, disabled }: { photos: PhotoItem[]; setPhotos: (fn: (x: PhotoItem[]) => PhotoItem[]) => void; disabled: boolean }) {
  const t = useMessages().admin.gear;
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const latest = useRef(photos);
  useEffect(() => {
    latest.current = photos;
  }, [photos]);
  useEffect(
    () => () =>
      latest.current.forEach((p) => {
        if (p.frame) [p.frame.originalUrl, p.frame.framedUrl].forEach((u) => u && URL.revokeObjectURL(u));
        else if (p.file) URL.revokeObjectURL(p.url);
      }),
    [],
  );
  const chooseFramed = (key: string, on: boolean) =>
    setPhotos((x) =>
      x.map((y) =>
        y.key === key && y.frame?.framed
          ? { ...y, file: on ? y.frame.framed : y.frame.original, url: on ? y.frame.framedUrl! : y.frame.originalUrl, frame: { ...y.frame, state: on ? "framed" : "asTaken" } }
          : y,
      ),
    );
  const kept = photos.filter((p) => !p.remove);

  const add = (files: FileList | null) => {
    if (files) {
      const room = 12 - kept.length;
      const added: PhotoItem[] = [...files].slice(0, Math.max(0, room)).map((file) => {
        const url = URL.createObjectURL(file);
        return { key: newId(), file, url, alt: "", frame: { state: "working", original: file, originalUrl: url } };
      });
      setPhotos((x) => [...x, ...added]);
      // Auto-frame each new photo (same size and position on every card); one at a time to spare the phone.
      void (async () => {
        for (const p of added) {
          const r = await autoFrame(p.file!).catch(() => ({ file: p.file!, framed: false as const, reason: undefined }));
          setPhotos((x) =>
            x.map((y) => {
              if (y.key !== p.key || !y.frame) return y;
              if (!r.framed) return { ...y, frame: { ...y.frame, state: "notPossible", reason: r.reason } };
              const framedUrl = URL.createObjectURL(r.file);
              return { ...y, file: r.file, url: framedUrl, frame: { ...y.frame, state: "framed", framed: r.file, framedUrl } };
            }),
          );
        }
      })();
    }
    if (camera.current) camera.current.value = "";
    if (gallery.current) gallery.current.value = "";
  };
  const move = (key: string, dir: -1 | 1) =>
    setPhotos((x) => {
      const list = x.filter((p) => !p.remove);
      const gone = x.filter((p) => p.remove);
      const i = list.findIndex((p) => p.key === key);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return x;
      [list[i], list[j]] = [list[j], list[i]];
      return [...list, ...gone];
    });
  const drop = (p: PhotoItem) =>
    setPhotos((x) =>
      p.id
        ? x.map((y) => (y.key === p.key ? { ...y, remove: true } : y))
        : ([p.url, p.frame?.originalUrl, p.frame?.framedUrl].forEach((u) => u && URL.revokeObjectURL(u)), x.filter((y) => y.key !== p.key)),
    );
  const removed = photos.filter((p) => p.remove);

  return (
    <>
      <p className="text-sm text-muted">{t.photos.intro}</p>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Button variant="secondary" className="px-2 whitespace-nowrap sm:px-4" onClick={() => camera.current?.click()} disabled={disabled || kept.length >= 12}>
          <Camera aria-hidden className="size-5" />
          {t.newGear.camera}
        </Button>
        <Button variant="secondary" className="px-2 whitespace-nowrap sm:px-4" onClick={() => gallery.current?.click()} disabled={disabled || kept.length >= 12}>
          <ImagePlus aria-hidden className="size-5" />
          {t.newGear.gallery}
        </Button>
        <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => add(e.target.files)} />
        <input ref={gallery} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => add(e.target.files)} />
      </div>
      {kept.length === 0 ? (
        <p className="text-muted">{t.photos.none}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {kept.map((p, i) => (
            <li key={p.key} className="flex flex-wrap gap-3 rounded-card border border-line p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt="" className="aspect-[4/3] w-24 shrink-0 self-start rounded bg-off-white object-contain" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {i === 0 && <span className="text-sm text-muted">{t.newGear.firstPhoto}</span>}
                  {!p.id && <StatusLabel tone="info">{t.newGear.newPhoto}</StatusLabel>}
                </div>
                {p.frame && (
                  <div className="flex flex-col items-start gap-0.5 text-sm">
                    <span className={cn("font-medium", p.frame.state === "notPossible" ? "text-warning" : "text-muted")}>
                      {p.frame.state === "working"
                        ? t.photos.frame.working
                        : p.frame.state === "framed"
                          ? t.photos.frame.framed
                          : p.frame.state === "asTaken"
                            ? t.photos.frame.asTaken
                            : p.frame.reason === "busy"
                              ? t.photos.frame.busy
                              : t.photos.frame.notPossible}
                    </span>
                    {(p.frame.state === "framed" || p.frame.state === "asTaken") && (
                      <button type="button" disabled={disabled} onClick={() => chooseFramed(p.key, p.frame!.state === "asTaken")} className="flex min-h-11 items-center font-medium underline underline-offset-4">
                        {p.frame.state === "framed" ? t.photos.frame.useOriginal : t.photos.frame.useFramed}
                      </button>
                    )}
                  </div>
                )}
                <label className="flex flex-col gap-1">
                  <span className="text-sm font-medium">{t.photos.alt}</span>
                  <input className={inputClass} value={p.alt} placeholder={t.newGear.altPlaceholder} onChange={(e) => setPhotos((x) => x.map((y) => (y.key === p.key ? { ...y, alt: e.target.value } : y)))} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" aria-label={t.photos.moveUp} disabled={disabled || i === 0} onClick={() => move(p.key, -1)}>
                    <ArrowUp aria-hidden className="size-5" />
                  </Button>
                  <Button variant="secondary" aria-label={t.photos.moveDown} disabled={disabled || i === kept.length - 1} onClick={() => move(p.key, 1)}>
                    <ArrowDown aria-hidden className="size-5" />
                  </Button>
                  <Button variant="danger" className="sm:ml-auto" disabled={disabled} onClick={() => drop(p)}>
                    <Trash2 aria-hidden className="size-5" />
                    {t.newGear.removeUnit}
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {removed.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">{fill(t.newGear.photosRemoved, { n: removed.length })}</span>
          <Button variant="ghost" disabled={disabled} onClick={() => setPhotos((x) => x.map((y) => ({ ...y, remove: false })))}>
            <Undo2 aria-hidden className="size-4" />
            {t.newGear.undo}
          </Button>
        </div>
      )}
    </>
  );
}

export function UnitsEditor({
  units,
  setUnits,
  locations,
  disabled,
  error,
}: {
  units: UnitItem[];
  setUnits: (fn: (x: UnitItem[]) => UnitItem[]) => void;
  locations: { id: string; name: string }[];
  disabled: boolean;
  error: string | null;
}) {
  const t = useMessages().admin.gear;
  const u = t.unitsSection;
  const today = useToday();
  // Saved units of this gear: their labels open in a new tab (owner, 22 Dec 2026).
  const saved = units.filter((x) => x.id && !x.remove).map((x) => x.id!);
  const set = <K extends keyof UnitItem>(key: string, k: K, val: UnitItem[K]) => setUnits((x) => x.map((y) => (y.key === key ? { ...y, [k]: val } : y)));
  const blank = (): UnitItem => ({ key: newId(), serial: "", label: "", locationId: units[units.length - 1]?.locationId ?? locations[0]?.id ?? "", condition: "good", purchaseDate: "", purchaseCost: "", notes: "", active: true });

  return (
    <>
      <p className="text-sm text-muted">{t.newGear.unitsIntro}</p>
      <ul className="flex flex-col gap-3">
        {units.map((x, i) => (
          <li key={x.key} className={cn("flex flex-col gap-2 rounded-card border p-3", x.remove ? "border-danger" : "border-line")}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex flex-wrap items-center gap-2 font-semibold">
                {x.id ? x.label || x.serial : fill(t.newGear.unitN, { n: i + 1 })}
                {x.isDemo && <span className="rounded bg-off-white px-1.5 text-xs font-semibold text-muted">DEMO</span>}
                {!x.id && <StatusLabel tone="info">{t.newGear.newUnit}</StatusLabel>}
              </span>
              {x.remove ? (
                <Button variant="ghost" disabled={disabled} onClick={() => set(x.key, "remove", false)}>
                  <Undo2 aria-hidden className="size-5" />
                  {t.newGear.undo}
                </Button>
              ) : (
                <Button variant="danger" disabled={disabled} onClick={() => (x.id ? set(x.key, "remove", true) : setUnits((all) => all.filter((y) => y.key !== x.key)))}>
                  <Trash2 aria-hidden className="size-5" />
                  {t.newGear.removeUnit}
                </Button>
              )}
            </div>
            {x.remove ? (
              <p className="text-sm font-medium text-danger">{t.newGear.unitWillGo}</p>
            ) : (
              <>
                <div className="flex flex-col gap-3 md:grid md:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="font-medium">{u.serial}</span>
                  <input className={inputClass} value={x.serial} autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={(e) => set(x.key, "serial", e.target.value)} />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-medium">{u.location}</span>
                  <Select className={inputClass} value={x.locationId} onChange={(e) => set(x.key, "locationId", e.target.value)}>
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </Select>
                </label>
                </div>
                <details className="group">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 font-medium underline underline-offset-4 [&::-webkit-details-marker]:hidden">
                    {t.newGear.moreDetails}
                    <ChevronDown aria-hidden className="size-5 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                  </summary>
                  <div className="flex flex-col gap-3 pt-2">
                    <label className="flex flex-col gap-1">
                      <span className="font-medium">{u.label}</span>
                      <span className="text-sm text-muted">{u.labelHelp}</span>
                      <input className={inputClass} value={x.label} onChange={(e) => set(x.key, "label", e.target.value)} />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-medium">{u.condition}</span>
                      <Select className={inputClass} value={x.condition} onChange={(e) => set(x.key, "condition", e.target.value as UnitItem["condition"])}>
                        {CONDITIONS.map((c) => (
                          <option key={c} value={c}>
                            {u.conditions[c]}
                          </option>
                        ))}
                      </Select>
                    </label>
                    <DateField label={u.purchaseDate} optional value={x.purchaseDate} onChange={(d) => set(x.key, "purchaseDate", d)} min={today && addDays(today, -365 * 5)} max={today} />
                    <label className="flex flex-col gap-1">
                      <span className="font-medium">{u.purchaseCost}</span>
                      <input inputMode="numeric" className={inputClass} value={x.purchaseCost} onChange={(e) => set(x.key, "purchaseCost", e.target.value.replace(/[^\d]/g, ""))} />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-medium">{u.notes}</span>
                      <textarea rows={2} className={cn(inputClass, "py-2")} value={x.notes} onChange={(e) => set(x.key, "notes", e.target.value)} />
                    </label>
                    <Checkbox label={u.active} checked={x.active} onChange={(e) => set(x.key, "active", e.target.checked)} />
                  </div>
                </details>
                {x.id && (
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/admin/units/${x.id}`} className="flex min-h-11 items-center gap-2 rounded-card border border-line px-3 font-medium hover:bg-hover">
                      {u.history}
                    </Link>
                    <a href={`/admin/labels?unit=${x.id}`} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-2 rounded-card border border-line px-3 font-medium hover:bg-hover">
                      <QrCode aria-hidden className="size-5" />
                      {u.qrLabel}
                    </a>
                  </div>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {units.filter((x) => !x.remove).length === 0 && <StatusLabel tone="danger">{u.none}</StatusLabel>}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={disabled || units.length >= 30} onClick={() => setUnits((x) => [...x, blank()])}>
          <Plus aria-hidden className="size-5" />
          {t.newGear.addUnit}
        </Button>
        {saved.length > 0 && (
          <a
            href={`/admin/labels?units=${saved.join(",")}`}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-12 items-center gap-2 rounded-card border border-line px-4 font-semibold hover:bg-hover"
          >
            <QrCode aria-hidden className="size-5" />
            {u.qrLabels}
          </a>
        )}
      </div>
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
    </>
  );
}
