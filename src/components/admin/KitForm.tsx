"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, CircleAlert, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, SelectField, TextField } from "@/components/ui/Field";
import { inputClass } from "@/components/ui/styles";
import { ActionBar } from "@/components/layout/BottomNav";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { formatRs } from "@/lib/format";
import { archiveKit, saveKit, type KitInput } from "@/app/admin/(app)/kits/actions";

type Product = { id: string; name: string; dailyPrice: number; deposit: number };
type Row = { key: number; productId: string; qty: string };

export type KitFormValue = { id?: string; name: string; description: string; dailyPrice: string; deposit: string; published: boolean; archived: boolean; discountTiers: Tier[] | null; items: { productId: string; qty: number }[] };

type Tier = { min_days: number; percent: number };

/** Add or edit a kit: name, price, deposit and what is inside. One Save. */
export function KitForm({ products, value }: { products: Product[]; value: KitFormValue }) {
  const t = useMessages().admin.kits;
  const router = useRouter();
  const [name, setName] = useState(value.name);
  const [description, setDescription] = useState(value.description);
  const [dailyPrice, setDailyPrice] = useState(value.dailyPrice);
  const [deposit, setDeposit] = useState(value.deposit);
  const [published, setPublished] = useState(value.published);
  // Long-rental discount: "shop" = Settings, "none" = off, "own" = this kit's levels.
  const [tiers, setTiers] = useState<Tier[] | null>(value.discountTiers);
  const mode = tiers === null ? "shop" : tiers.length ? "own" : "none";
  const [rows, setRows] = useState<Row[]>(value.items.length ? value.items.map((i, n) => ({ key: n, productId: i.productId, qty: String(i.qty) })) : [{ key: 0, productId: "", qty: "1" }]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const byId = new Map(products.map((p) => [p.id, p]));
  const chosen = rows.map((r) => ({ p: byId.get(r.productId), qty: Number(r.qty) || 0 })).filter((r) => r.p);
  const separate = chosen.reduce((n, r) => n + r.p!.dailyPrice * r.qty, 0);
  const separateDeposit = chosen.reduce((n, r) => n + r.p!.deposit * r.qty, 0);

  const setRow = (key: number, patch: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function submit() {
    setError(null);
    const input: KitInput = {
      id: value.id,
      name,
      description,
      dailyPrice,
      deposit,
      published,
      discountTiers: tiers,
      items: rows.filter((r) => r.productId).map((r) => ({ productId: r.productId, qty: r.qty })),
    };
    start(async () => {
      const r = await saveKit(input);
      if (!r.ok) return setError(r.error);
      router.replace(`/admin/kits?saved=${r.id}`);
    });
  }

  return (
    <form
      className="flex flex-col gap-4 pb-24 md:gap-6 md:pb-0"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <section className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4">
        <TextField label={t.name} value={name} onChange={(e) => setName(e.currentTarget.value)} maxLength={120} validate={(v) => (v.trim().length < 2 ? t.errors.name : null)} />
        <label className="flex flex-col gap-1.5">
          <span className="font-medium">
            {t.description} <span className="font-normal text-muted">{t.optional}</span>
          </span>
          <textarea className={`${inputClass} min-h-28 py-3`} value={description} onChange={(e) => setDescription(e.currentTarget.value)} maxLength={2000} />
        </label>
      </section>

      <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4" aria-labelledby="kit-items">
        <h2 id="kit-items" className="text-xl font-bold">
          {t.items}
        </h2>
        <p className="text-sm text-muted">{t.itemsHelp}</p>
        <ul className="flex flex-col gap-3">
          {rows.map((r, n) => (
            <li key={r.key} className="flex flex-col gap-2 rounded-card border border-line p-3">
              <SelectField label={fill(t.item, { n: n + 1 })} value={r.productId} onChange={(e) => setRow(r.key, { productId: e.currentTarget.value })}>
                <option value="">{t.pickItem}</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id} disabled={p.id !== r.productId && rows.some((x) => x.productId === p.id)}>
                    {p.name}
                  </option>
                ))}
              </SelectField>
              <div className="flex items-end justify-between gap-3">
                <TextField label={t.qty} inputMode="numeric" value={r.qty} onChange={(e) => setRow(r.key, { qty: e.currentTarget.value.replace(/\D/g, "").slice(0, 2) })} className="w-24" />
                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setRows(rows.filter((x) => x.key !== r.key))}
                    className="flex min-h-11 items-center gap-2 rounded-card px-3 font-medium text-danger hover:bg-hover"
                  >
                    <Trash2 aria-hidden className="size-5" />
                    {t.removeItem}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
        {rows.length < 20 && (
          <Button variant="secondary" onClick={() => setRows([...rows, { key: Math.max(...rows.map((r) => r.key)) + 1, productId: "", qty: "1" }])} className="self-start sm:w-auto">
            <Plus aria-hidden className="size-5" />
            {t.addItem}
          </Button>
        )}
      </section>

      <section className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4">
        <TextField label={t.dailyPrice} hint={separate ? fill(t.separateHint, { amount: formatRs(separate) }) : undefined} inputMode="numeric" value={dailyPrice} onChange={(e) => setDailyPrice(e.currentTarget.value.replace(/\D/g, ""))} validate={(v) => (Number(v) >= 1 ? null : t.errors.dailyPrice)} />
        <TextField label={t.deposit} hint={separateDeposit ? fill(t.separateDepositHint, { amount: formatRs(separateDeposit) }) : undefined} inputMode="numeric" value={deposit} onChange={(e) => setDeposit(e.currentTarget.value.replace(/\D/g, ""))} validate={(v) => (v !== "" && Number(v) >= 0 ? null : t.errors.deposit)} />
        <SelectField
          label={t.longRental}
          hint={t.longRentalHint}
          value={mode}
          onChange={(e) => {
            const m = e.currentTarget.value;
            setTiers(m === "shop" ? null : m === "none" ? [] : [{ min_days: 3, percent: 10 }, { min_days: 7, percent: 25 }]);
          }}
        >
          <option value="shop">{t.longRentalShop}</option>
          <option value="own">{t.longRentalOwn}</option>
          <option value="none">{t.longRentalNone}</option>
        </SelectField>
        {tiers && tiers.length > 0 && (
          <div className="flex flex-col gap-2">
            {tiers.map((tier, i) => (
              <div key={i} className="flex items-end gap-2">
                <TextField
                  label={t.fromDays}
                  inputMode="numeric"
                  value={String(tier.min_days)}
                  onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, min_days: Number(e.currentTarget.value.replace(/\D/g, "")) || 0 } : x)))}
                />
                <TextField
                  label={t.percentOff}
                  inputMode="numeric"
                  value={String(tier.percent)}
                  onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, percent: Number(e.currentTarget.value.replace(/\D/g, "")) || 0 } : x)))}
                />
                <Button variant="danger" aria-label={t.removeLevel} onClick={() => setTiers(tiers.filter((_, j) => j !== i))}>
                  <Trash2 aria-hidden className="size-5" />
                </Button>
              </div>
            ))}
            {tiers.length < 6 && (
              <Button variant="secondary" className="self-start" onClick={() => setTiers([...tiers, { min_days: 14, percent: 30 }])}>
                <Plus aria-hidden className="size-5" />
                {t.addLevel}
              </Button>
            )}
          </div>
        )}
        <Checkbox label={t.published} checked={published} onChange={(e) => setPublished(e.currentTarget.checked)} />
      </section>

      {error && (
        <p role="alert" className="flex items-start gap-2 font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {error}
        </p>
      )}

      <div className="hidden md:block">
        <Button type="submit" size="lg" loading={pending} loadingLabel={t.save} className="md:w-auto">
          {t.save}
        </Button>
      </div>
      {value.id && (
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await archiveKit(value.id!, !value.archived);
              if (!r.ok) return setError(r.error);
              router.replace("/admin/kits");
            })
          }
          className="self-start sm:w-auto"
        >
          {value.archived ? <ArchiveRestore aria-hidden className="size-5" /> : <Archive aria-hidden className="size-5" />}
          {value.archived ? t.restore : t.archive}
        </Button>
      )}
      <ActionBar>
        <Button type="submit" size="lg" loading={pending} loadingLabel={t.save}>
          {t.save}
        </Button>
      </ActionBar>
    </form>
  );
}
