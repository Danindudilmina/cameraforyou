"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, inputClass } from "@/components/ui/Field";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { useMessages } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { saveProduct } from "@/app/admin/(app)/gear/actions";

const SHOOT = ["wedding", "portrait", "travel", "video", "wildlife", "events"] as const;

export type ProductFormValue = {
  id?: string;
  name: string;
  categoryId: string;
  brandName: string;
  summary: string;
  description: string;
  mount: string;
  sensor: string;
  dailyPrice: string;
  deposit: string;
  replacementValue: string;
  discountTiers: { min_days: number; percent: number }[] | null;
  inBox: string;
  specs: string;
  shootTypes: string[];
  searchTerms: string;
  damageInfo: string;
  worksWith: string[];
  popular: boolean;
  published: boolean;
};

type Props = {
  value: ProductFormValue;
  categories: { id: string; name: string }[];
  brands: string[];
  otherProducts: { id: string; name: string }[];
  isDemo?: boolean;
};

const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

function parseSpecs(s: string): [string, string][] {
  return lines(s)
    .map((l) => {
      const i = l.indexOf(":");
      return i > 0 ? ([l.slice(0, i).trim(), l.slice(i + 1).trim()] as [string, string]) : null;
    })
    .filter((x): x is [string, string] => Boolean(x && x[0] && x[1]));
}

const digits = (s: string) => s.replace(/[^\d]/g, "");

export function ProductForm({ value, categories, brands, otherProducts, isDemo }: Props) {
  const messages = useMessages();
  const t = messages.admin.gear;
  const f = t.fields;
  const router = useRouter();
  const [v, setV] = useState(value);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const ids = useId();
  const id = (k: string) => `${ids}-${k}`;
  const set = <K extends keyof ProductFormValue>(k: K, val: ProductFormValue[K]) => setV((x) => ({ ...x, [k]: val }));

  const checkRequired = (k: "name" | "dailyPrice") => {
    const val = v[k].trim();
    const bad = k === "name" ? val.length < 2 : !(Number(digits(val)) > 0);
    setErrors((e) => ({ ...e, [k]: bad ? (k === "name" ? t.errors.required : t.errors.price) : "" }));
  };

  const submit = () => {
    setMessage(null);
    start(async () => {
      const r = await saveProduct({
        id: v.id,
        name: v.name,
        categoryId: v.categoryId,
        brandName: v.brandName,
        summary: v.summary,
        description: v.description,
        mount: v.mount,
        sensor: v.sensor,
        dailyPrice: digits(v.dailyPrice),
        deposit: digits(v.deposit) || "0",
        replacementValue: digits(v.replacementValue),
        discountTiers: v.discountTiers,
        inBox: lines(v.inBox),
        specs: parseSpecs(v.specs),
        shootTypes: v.shootTypes as (typeof SHOOT)[number][],
        searchTerms: v.searchTerms.split(",").map((s) => s.trim()).filter(Boolean),
        damageInfo: v.damageInfo,
        worksWith: v.worksWith,
        popular: v.popular,
        published: v.published,
      });
      if (!r.ok) {
        if (r.field) {
          setErrors((e) => ({ ...e, [r.field!]: r.error }));
          document.getElementById(id(r.field))?.focus();
        }
        setMessage({ ok: false, text: r.error });
        return;
      }
      if (!v.id && r.data) {
        router.push(`/admin/gear/${r.data.id}#photos`);
        return;
      }
      setMessage({ ok: true, text: t.saved });
      router.refresh();
    });
  };

  const field = (k: keyof ProductFormValue, label: string, opts: { help?: string; mode?: "numeric" | "text"; area?: boolean; rows?: number; onBlur?: () => void; list?: string } = {}) => {
    const err = errors[k];
    const common = {
      id: id(k),
      value: v[k] as string,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(k, e.target.value as never),
      onBlur: opts.onBlur,
      "aria-invalid": err ? true : undefined,
      "aria-describedby": [opts.help ? id(`${k}-help`) : "", err ? id(`${k}-err`) : ""].filter(Boolean).join(" ") || undefined,
    };
    return (
      <div className="flex flex-col gap-1">
        <label htmlFor={id(k)} className="font-medium">
          {label}
        </label>
        {opts.help && (
          <p id={id(`${k}-help`)} className="text-sm text-muted">
            {opts.help}
          </p>
        )}
        {opts.area ? (
          <textarea {...common} rows={opts.rows ?? 4} className={cn(inputClass, "py-2")} />
        ) : (
          <input {...common} inputMode={opts.mode} list={opts.list} autoComplete="off" className={inputClass} />
        )}
        {err && (
          <p id={id(`${k}-err`)} className="text-sm font-medium text-danger">
            {err}
          </p>
        )}
      </div>
    );
  };

  const section = (title: string, children: React.ReactNode) => (
    <section className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4">
      <h2 className="text-xl font-bold">{title}</h2>
      {children}
    </section>
  );

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-4"
    >
      {isDemo && <StatusLabel tone="info">{t.demoNote}</StatusLabel>}

      {section(
        t.sections.basics,
        <>
          {field("name", f.name, { help: f.nameHelp, onBlur: () => checkRequired("name") })}
          <div className="flex flex-col gap-1">
            <label htmlFor={id("categoryId")} className="font-medium">
              {f.category}
            </label>
            <select id={id("categoryId")} value={v.categoryId} onChange={(e) => set("categoryId", e.target.value)} className={inputClass}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          {field("brandName", f.brand, { help: f.brandHelp, list: id("brands") })}
          <datalist id={id("brands")}>
            {brands.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
          {field("summary", f.summary, { help: f.summaryHelp })}
          {field("mount", f.mount, { help: f.mountHelp })}
          {field("sensor", f.sensor, { help: f.sensorHelp })}
        </>,
      )}

      {section(
        t.sections.prices,
        <>
          {field("dailyPrice", f.dailyPrice, { mode: "numeric", onBlur: () => checkRequired("dailyPrice") })}
          {field("deposit", f.deposit, { mode: "numeric" })}
          {field("replacementValue", f.replacementValue, { mode: "numeric" })}
          <div className="flex flex-col gap-2">
            <Checkbox
              label={f.ownDiscounts}
              checked={v.discountTiers !== null}
              onChange={(e) =>
                set(
                  "discountTiers",
                  e.target.checked
                    ? [
                        { min_days: 3, percent: 10 },
                        { min_days: 7, percent: 25 },
                      ]
                    : null,
                )
              }
            />
            <p className="-mt-2 pl-8 text-sm text-muted">{f.discountsHelp}</p>
            {v.discountTiers && (
              <div className="flex flex-col gap-2 pl-8">
                {v.discountTiers.map((tier, i) => (
                  <div key={i} className="flex items-end gap-2">
                    <div className="flex flex-1 flex-col gap-1">
                      <label htmlFor={id(`tier-d-${i}`)} className="text-sm">
                        {f.fromDays}
                      </label>
                      <input
                        id={id(`tier-d-${i}`)}
                        inputMode="numeric"
                        className={inputClass}
                        value={tier.min_days}
                        onChange={(e) => set("discountTiers", v.discountTiers!.map((x, j) => (j === i ? { ...x, min_days: Number(digits(e.target.value)) || 0 } : x)))}
                      />
                    </div>
                    <div className="flex flex-1 flex-col gap-1">
                      <label htmlFor={id(`tier-p-${i}`)} className="text-sm">
                        {f.percentOff}
                      </label>
                      <input
                        id={id(`tier-p-${i}`)}
                        inputMode="numeric"
                        className={inputClass}
                        value={tier.percent}
                        onChange={(e) => set("discountTiers", v.discountTiers!.map((x, j) => (j === i ? { ...x, percent: Number(digits(e.target.value)) || 0 } : x)))}
                      />
                    </div>
                    <Button variant="danger" aria-label={f.removeLevel} onClick={() => set("discountTiers", v.discountTiers!.filter((_, j) => j !== i))}>
                      <Trash2 aria-hidden className="size-5" />
                    </Button>
                  </div>
                ))}
                <Button variant="secondary" className="self-start" onClick={() => set("discountTiers", [...v.discountTiers!, { min_days: 14, percent: 30 }])}>
                  <Plus aria-hidden className="size-5" />
                  {f.addLevel}
                </Button>
              </div>
            )}
          </div>
        </>,
      )}

      {section(
        t.sections.details,
        <>
          {field("description", f.description, { area: true, rows: 5 })}
          {field("inBox", f.inBox, { help: f.inBoxHelp, area: true })}
          {field("specs", f.specs, { help: f.specsHelp, area: true, rows: 6 })}
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 font-medium">{f.shootTypes}</legend>
            <div className="grid grid-cols-2 gap-x-3">
              {SHOOT.map((s) => (
                <Checkbox
                  key={s}
                  label={messages.shootTypes[s]}
                  checked={v.shootTypes.includes(s)}
                  onChange={() => set("shootTypes", v.shootTypes.includes(s) ? v.shootTypes.filter((x) => x !== s) : [...v.shootTypes, s])}
                />
              ))}
            </div>
          </fieldset>
          {field("searchTerms", f.searchTerms, { help: f.searchTermsHelp })}
          {field("damageInfo", f.damageInfo, { area: true, rows: 3 })}
          {otherProducts.length > 0 && (
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 font-medium">{f.worksWith}</legend>
              <div className="flex max-h-64 flex-col overflow-y-auto rounded-card border border-line px-3">
                {otherProducts.map((p) => (
                  <Checkbox
                    key={p.id}
                    label={p.name}
                    checked={v.worksWith.includes(p.id)}
                    onChange={() => set("worksWith", v.worksWith.includes(p.id) ? v.worksWith.filter((x) => x !== p.id) : [...v.worksWith, p.id])}
                  />
                ))}
              </div>
            </fieldset>
          )}
        </>,
      )}

      {section(
        t.sections.visibility,
        <>
          <Checkbox label={f.published} checked={v.published} onChange={(e) => set("published", e.target.checked)} />
          <Checkbox label={f.popular} checked={v.popular} onChange={(e) => set("popular", e.target.checked)} />
        </>,
      )}

      {message && (
        <p role="status" className={cn("font-medium", message.ok ? "text-success" : "text-danger")}>
          {message.text}
        </p>
      )}
      {/* Main action stays at the bottom of the screen on phones */}
      <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-surface px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <Button type="submit" size="lg" loading={pending} className="sm:w-auto">
          {v.id ? t.save : t.create}
        </Button>
      </div>
    </form>
  );
}
