"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { RadioCard, TextField } from "@/components/ui/Field";
import { DateTimeRangeField, SearchList } from "@/components/ui/DatePickers";
import { Sheet } from "@/components/ui/Sheet";
import { ReasonField } from "@/components/admin/ReasonField";
import { useMessages } from "@/i18n/client";
import { addBlock, endBlock } from "@/app/admin/(app)/calendar/actions";

export function BlockForm({ units, today }: { units: { id: string; label: string }[]; today: string }) {
  const { calendar: c, reasons } = useMessages().admin;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({ unitId: units[0]?.id ?? "", kind: "maintenance" as "maintenance" | "block", from: `${today}T09:00`, to: `${today}T19:00`, reason: "" });

  const save = () =>
    start(async () => {
      setError(null);
      const r = await addBlock(f);
      if (!r.ok) return setError(r.error);
      setOpen(false);
      router.refresh();
    });

  if (!units.length) return null;
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Plus aria-hidden className="size-5" />
        {c.addBlock}
      </Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={c.blockTitle}
        footer={
          <Button size="lg" loading={pending} onClick={save}>
            {c.save}
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="text-muted">{c.blockIntro}</p>
          <SearchList label={c.unitField} options={units} value={f.unitId} onChange={(unitId) => setF({ ...f, unitId })} />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 font-medium">{c.kindField}</legend>
            {(["maintenance", "block"] as const).map((k) => (
              <RadioCard key={k} name="kind" label={c.blockKinds[k]} checked={f.kind === k} onChange={() => setF({ ...f, kind: k, reason: "" })} />
            ))}
          </fieldset>
          <DateTimeRangeField label={c.blockDays} from={f.from} to={f.to} onChange={(from, to) => setF({ ...f, from, to })} fromTimeLabel={c.from} untilTimeLabel={c.until} />
          <ReasonField key={f.kind} label={c.reason} optional none={reasons.noNote} reasons={f.kind === "maintenance" ? reasons.maintenance : reasons.block} value={f.reason} onChange={(reason) => setF({ ...f, reason })} />
          {error && (
            <p role="alert" className="font-medium text-danger">
              {error}
            </p>
          )}
        </div>
      </Sheet>
    </>
  );
}

export function EndBlockButton({ id, maintenance }: { id: string; maintenance: boolean }) {
  const c = useMessages().admin.calendar;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [cost, setCost] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
      {maintenance && (
        <TextField label={c.cost} optional inputMode="numeric" value={cost} onChange={(e) => setCost(e.currentTarget.value.replace(/\D/g, ""))} className="sm:w-40" />
      )}
      <Button
        variant="secondary"
        loading={pending}
        onClick={() =>
          start(async () => {
            const r = await endBlock(id, cost ? Number(cost) : null);
            if (!r.ok) return setError(r.error);
            router.refresh();
          })
        }
      >
        {c.endBlock}
      </Button>
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
