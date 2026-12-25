"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, CircleAlert, CircleCheck, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, SelectField, TextField } from "@/components/ui/Field";
import { inputClass } from "@/components/ui/styles";
import { ActionBar } from "@/components/layout/BottomNav";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { FINDER_TYPES, type FinderRules, type FinderType } from "@/lib/finder";
import { saveFinderRules } from "@/app/admin/(app)/finder/actions";

type Gear = { id: string; name: string; tagged: string[] };

/** Owner edits the gear finder: budget steps, and for each shoot type on/off, a tip and gear shown first. */
export function FinderRulesForm({ initial, gear }: { initial: FinderRules; gear: Gear[] }) {
  const t = useMessages();
  const f = t.admin.finder;
  const [budgets, setBudgets] = useState<string[]>(() => [0, 1, 2, 3].map((i) => (initial.budgets[i] ? String(initial.budgets[i]) : "")));
  const [types, setTypes] = useState(initial.types);
  const [adding, setAdding] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const name = new Map(gear.map((g) => [g.id, g.name]));

  const setType = (k: FinderType, patch: Partial<FinderRules["types"][FinderType]>) => setTypes((cur) => ({ ...cur, [k]: { ...cur[k], ...patch } }));
  const move = (k: FinderType, i: number, by: number) => {
    const picks = [...types[k].picks];
    const [x] = picks.splice(i, 1);
    picks.splice(i + by, 0, x);
    setType(k, { picks });
  };

  return (
    <form
      className="flex flex-col gap-4 pb-24 md:gap-6 md:pb-0"
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(null);
        const steps = budgets.map((b) => Number(b.replace(/[^\d]/g, ""))).filter((n) => n > 0);
        start(async () => {
          const r = await saveFinderRules({ budgets: steps, types });
          setMsg(r.ok ? { ok: true, text: f.saved } : { ok: false, text: r.error });
        });
      }}
    >
      <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
        <h2 className="text-xl font-bold">{f.budgetsTitle}</h2>
        <p className="text-sm text-muted">{f.budgetsHelp}</p>
        <div className="flex flex-col gap-3 sm:grid sm:grid-cols-2 md:grid-cols-4">
        {budgets.map((b, i) => (
          <TextField
            key={i}
            label={fill(f.budgetStep, { n: i + 1 })}
            optional={i > 0}
            inputMode="numeric"
            value={b}
            onChange={(e) => {
              const v = e.currentTarget.value;
              setBudgets((cur) => cur.map((x, j) => (j === i ? v : x)));
            }}
          />
        ))}
        </div>
      </section>

      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start md:gap-6">
      {FINDER_TYPES.map((k) => {
        const r = types[k];
        const tagged = gear.filter((g) => g.tagged.includes(k)).length;
        const choices = gear.filter((g) => !r.picks.includes(g.id));
        return (
          <section key={k} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
            <h2 className="text-xl font-bold">{t.shootTypes[k]}</h2>
            <Checkbox label={f.show} checked={r.on} onChange={(e) => setType(k, { on: e.currentTarget.checked })} />
            {r.on && (
              <>
                <p className="text-sm text-muted">{fill(f.tagged, { n: tagged })}</p>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium">
                    {f.tip} <span className="font-normal text-muted">({t.fields.optional})</span>
                  </span>
                  <span className="text-sm text-muted">{f.tipHint}</span>
                  <textarea className={`${inputClass} min-h-24 py-3`} value={r.tip} maxLength={400} onChange={(e) => setType(k, { tip: e.currentTarget.value })} />
                </label>
                <div className="flex flex-col gap-2">
                  <span className="font-medium">{f.picks}</span>
                  <span className="text-sm text-muted">{f.picksHint}</span>
                  {r.picks.length > 0 && (
                    <ol className="flex flex-col divide-y divide-line rounded-card border border-line">
                      {r.picks.map((id, i) => (
                        <li key={id} className="flex items-center gap-1 py-1 pr-1 pl-3">
                          <span className="min-w-0 flex-1 break-words">{name.get(id) ?? f.gone}</span>
                          <button type="button" aria-label={f.up} disabled={i === 0} onClick={() => move(k, i, -1)} className="flex size-11 items-center justify-center rounded-card hover:bg-hover disabled:opacity-30">
                            <ArrowUp aria-hidden className="size-5" />
                          </button>
                          <button type="button" aria-label={f.down} disabled={i === r.picks.length - 1} onClick={() => move(k, i, 1)} className="flex size-11 items-center justify-center rounded-card hover:bg-hover disabled:opacity-30">
                            <ArrowDown aria-hidden className="size-5" />
                          </button>
                          <button type="button" aria-label={f.remove} onClick={() => setType(k, { picks: r.picks.filter((x) => x !== id) })} className="flex size-11 items-center justify-center rounded-card hover:bg-hover">
                            <X aria-hidden className="size-5" />
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}
                  {choices.length > 0 && r.picks.length < 30 && (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                      <SelectField label={f.addPick} value={adding[k] ?? ""} onChange={(e) => setAdding((cur) => ({ ...cur, [k]: e.currentTarget.value }))} className="flex-1">
                        <option value="">{f.choose}</option>
                        {choices.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </SelectField>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={!adding[k]}
                        className="sm:w-auto"
                        onClick={() => {
                          if (!adding[k]) return;
                          setType(k, { picks: [...r.picks, adding[k]] });
                          setAdding((cur) => ({ ...cur, [k]: "" }));
                        }}
                      >
                        <Plus aria-hidden className="size-5" />
                        {f.add}
                      </Button>
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        );
      })}
      </div>

      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`flex items-start gap-2 font-medium ${msg.ok ? "text-success" : "text-danger"}`}>
          {msg.ok ? <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0" /> : <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />}
          {msg.text}
        </p>
      )}
      <div className="hidden md:block">
        <Button type="submit" size="lg" loading={pending} loadingLabel={f.save} className="md:w-auto">
          {f.save}
        </Button>
      </div>
      <ActionBar>
        <Button type="submit" size="lg" loading={pending} loadingLabel={f.save}>
          {f.save}
        </Button>
      </ActionBar>
    </form>
  );
}
