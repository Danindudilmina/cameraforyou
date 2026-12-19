"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Camera, ImagePlus, Plus, QrCode, Trash2, Undo2, X } from "lucide-react";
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

/*
 * Photos and units inside the one gear form. Nothing is saved here: the form's single Save button
 * saves the gear, then these changes (see ProductForm).
 */

export type PhotoItem = { key: string; id?: string; url: string; alt: string; originalAlt?: string; file?: File; remove?: boolean };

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

export function PhotosEditor({ photos, setPhotos, disabled }: { photos: PhotoItem[]; setPhotos: (fn: (x: PhotoItem[]) => PhotoItem[]) => void; disabled: boolean }) {
  const t = useMessages().admin.gear;
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const latest = useRef(photos);
  useEffect(() => {
    latest.current = photos;
  }, [photos]);
  useEffect(() => () => latest.current.forEach((p) => p.file && URL.revokeObjectURL(p.url)), []);
  const kept = photos.filter((p) => !p.remove);

  const add = (files: FileList | null) => {
    if (files) {
      const room = 12 - kept.length;
      const added = [...files].slice(0, Math.max(0, room)).map((file) => ({ key: newId(), file, url: URL.createObjectURL(file), alt: "" }));
      setPhotos((x) => [...x, ...added]);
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
        : (URL.revokeObjectURL(p.url), x.filter((y) => y.key !== p.key)),
    );
  const removed = photos.filter((p) => p.remove);

  return (
    <>
      <p className="text-sm text-muted">{t.photos.intro}</p>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Button variant="secondary" onClick={() => camera.current?.click()} disabled={disabled || kept.length >= 12}>
          <Camera aria-hidden className="size-5" />
          {t.newGear.camera}
        </Button>
        <Button variant="secondary" onClick={() => gallery.current?.click()} disabled={disabled || kept.length >= 12}>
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
            <li key={p.key} className="flex gap-3 rounded-card border border-line p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt="" className="aspect-[4/3] w-24 shrink-0 self-start rounded bg-off-white object-contain" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {i === 0 && <span className="text-sm text-muted">{t.newGear.firstPhoto}</span>}
                  {!p.id && <StatusLabel tone="info">{t.newGear.newPhoto}</StatusLabel>}
                </div>
                <label className="flex flex-col gap-1">
                  <span className="text-sm font-medium">{t.photos.alt}</span>
                  <input className={inputClass} value={p.alt} placeholder={t.newGear.altPlaceholder} onChange={(e) => setPhotos((x) => x.map((y) => (y.key === p.key ? { ...y, alt: e.target.value } : y)))} />
                </label>
                <div className="flex gap-2">
                  <Button variant="secondary" aria-label={t.photos.moveUp} disabled={disabled || i === 0} onClick={() => move(p.key, -1)}>
                    <ArrowUp aria-hidden className="size-5" />
                  </Button>
                  <Button variant="secondary" aria-label={t.photos.moveDown} disabled={disabled || i === kept.length - 1} onClick={() => move(p.key, 1)}>
                    <ArrowDown aria-hidden className="size-5" />
                  </Button>
                  <Button variant="danger" className="ml-auto" aria-label={t.photos.remove} disabled={disabled} onClick={() => drop(p)}>
                    <X aria-hidden className="size-5" />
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
                {x.isDemo && <StatusLabel tone="info">DEMO</StatusLabel>}
                {!x.id && <StatusLabel tone="info">{t.newGear.newUnit}</StatusLabel>}
              </span>
              {x.remove ? (
                <Button variant="ghost" disabled={disabled} onClick={() => set(x.key, "remove", false)}>
                  <Undo2 aria-hidden className="size-5" />
                  {t.newGear.undo}
                </Button>
              ) : (
                <Button variant="ghost" disabled={disabled} onClick={() => (x.id ? set(x.key, "remove", true) : setUnits((all) => all.filter((y) => y.key !== x.key)))}>
                  <Trash2 aria-hidden className="size-5" />
                  {t.newGear.removeUnit}
                </Button>
              )}
            </div>
            {x.remove ? (
              <p className="text-sm font-medium text-danger">{t.newGear.unitWillGo}</p>
            ) : (
              <>
                <label className="flex flex-col gap-1">
                  <span className="font-medium">{u.serial}</span>
                  <input className={inputClass} value={x.serial} autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={(e) => set(x.key, "serial", e.target.value)} />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-medium">{u.location}</span>
                  <select className={inputClass} value={x.locationId} onChange={(e) => set(x.key, "locationId", e.target.value)}>
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </label>
                <details className="group">
                  <summary className="flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4">{t.newGear.moreDetails}</summary>
                  <div className="flex flex-col gap-3 pt-2">
                    <label className="flex flex-col gap-1">
                      <span className="font-medium">{u.label}</span>
                      <span className="text-sm text-muted">{u.labelHelp}</span>
                      <input className={inputClass} value={x.label} onChange={(e) => set(x.key, "label", e.target.value)} />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-medium">{u.condition}</span>
                      <select className={inputClass} value={x.condition} onChange={(e) => set(x.key, "condition", e.target.value as UnitItem["condition"])}>
                        {CONDITIONS.map((c) => (
                          <option key={c} value={c}>
                            {u.conditions[c]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <DateField label={u.purchaseDate} optional value={x.purchaseDate} onChange={(d) => set(x.key, "purchaseDate", d)} min={addDays(colomboDateKey(new Date()), -365 * 5)} max={colomboDateKey(new Date())} />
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
                    <Link href={`/admin/units/${x.id}`} className="flex min-h-11 items-center gap-2 rounded-card border border-line px-3 font-medium hover:bg-off-white">
                      {u.history}
                    </Link>
                    <a href={`/admin/labels?unit=${x.id}`} className="flex min-h-11 items-center gap-2 rounded-card border border-line px-3 font-medium hover:bg-off-white">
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
      <Button variant="secondary" className="self-start" disabled={disabled || units.length >= 30} onClick={() => setUnits((x) => [...x, blank()])}>
        <Plus aria-hidden className="size-5" />
        {t.newGear.addUnit}
      </Button>
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
    </>
  );
}
