"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, RadioCard, TextField } from "@/components/ui/Field";
import { DateField } from "@/components/ui/DatePickers";
import { ActionBar } from "@/components/layout/BottomNav";
import { useMessages } from "@/i18n/client";
import { saveCoupon, type CouponInput } from "@/app/admin/(app)/coupons/actions";

export type CouponFormValue = Omit<CouponInput, "value" | "maxUses" | "minSpend"> & { value: string; maxUses: string; minSpend: string; used: number };

/** Add or edit a coupon. The code can't change once saved (customers may already have it). */
export function CouponForm({ value }: { value: CouponFormValue }) {
  const t = useMessages().admin.coupons;
  const router = useRouter();
  const [v, setV] = useState(value);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (patch: Partial<CouponFormValue>) => setV({ ...v, ...patch });
  const digits = (s: string) => s.replace(/\D/g, "").slice(0, 9);
  const fieldError = (f: string) => (error?.field === f ? error.message : null);

  return (
    <form
      className="flex flex-col gap-4 pb-24 md:gap-6 md:pb-0"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await saveCoupon({ id: v.id, code: v.code, kind: v.kind, value: v.value, validTo: v.validTo, maxUses: v.maxUses, minSpend: v.minSpend, active: v.active, canCombine: v.canCombine, note: v.note });
          if (!r.ok) return setError({ message: r.error, field: r.field });
          router.replace("/admin/coupons?saved=1");
        });
      }}
    >
      <section className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4">
        {v.id ? (
          <p className="font-heading text-2xl font-bold tracking-wide">{v.code}</p>
        ) : (
          <TextField
            label={t.code}
            hint={t.codeHint}
            value={v.code}
            onChange={(e) => set({ code: e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })}
            maxLength={30}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            error={fieldError("code")}
          />
        )}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 font-medium">{t.kind}</legend>
          <RadioCard name="kind" label={t.percent} checked={v.kind === "percent"} onChange={() => set({ kind: "percent" })} />
          <RadioCard name="kind" label={t.amount} checked={v.kind === "amount"} onChange={() => set({ kind: "amount" })} />
        </fieldset>
        <TextField
          label={v.kind === "percent" ? t.valuePercent : t.valueAmount}
          inputMode="numeric"
          value={v.value}
          onChange={(e) => set({ value: digits(e.currentTarget.value) })}
          error={fieldError("value")}
        />
        <p className="text-sm text-muted">{t.depositNote}</p>
      </section>

      <section className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4">
        <DateField label={t.validTo} hint={t.validToHint} optional value={v.validTo} onChange={(validTo) => set({ validTo })} error={fieldError("validTo")} />
        <TextField label={t.maxUses} hint={t.maxUsesHint} inputMode="numeric" optional value={v.maxUses} onChange={(e) => set({ maxUses: digits(e.currentTarget.value) })} error={fieldError("maxUses")} />
        <TextField label={t.minSpend} hint={t.minSpendHint} inputMode="numeric" optional value={v.minSpend} onChange={(e) => set({ minSpend: digits(e.currentTarget.value) })} error={fieldError("minSpend")} />
        <Checkbox label={t.canCombine} checked={v.canCombine} onChange={(e) => set({ canCombine: e.currentTarget.checked })} />
        <p className="-mt-2 text-sm text-muted">{t.canCombineHint}</p>
        <TextField label={t.note} hint={t.noteHint} optional value={v.note} onChange={(e) => set({ note: e.currentTarget.value })} maxLength={300} />
        <Checkbox label={t.active} checked={v.active} onChange={(e) => set({ active: e.currentTarget.checked })} />
        {v.id && <p className="text-sm text-muted">{t.usedSoFar.replace("{n}", String(value.used))}</p>}
      </section>

      {error && !error.field && (
        <p role="alert" className="flex items-start gap-2 font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {error.message}
        </p>
      )}
      <div className="hidden md:block">
        <Button type="submit" size="lg" loading={pending} loadingLabel={t.save} className="md:w-auto">
          {t.save}
        </Button>
      </div>
      <ActionBar>
        <Button type="submit" size="lg" loading={pending} loadingLabel={t.save}>
          {t.save}
        </Button>
      </ActionBar>
    </form>
  );
}
