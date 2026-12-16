"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { previewImport, runImport, type ImportSummary } from "@/app/admin/(app)/gear/actions";

export function GearImport() {
  const t = useMessages().admin.gear;
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [csv, setCsv] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const pick = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    setCsv(text);
    setName(f.name);
    setMsg(null);
    start(async () => setSummary(await previewImport(text)));
  };
  const ready = summary && summary.errors.length === 0 && csv;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-11 items-center gap-2 self-start font-medium underline underline-offset-4">
        <Upload aria-hidden className="size-5" />
        {t.importCsv}
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t.importCsv}
        footer={
          <Button
            size="lg"
            disabled={!ready}
            loading={pending}
            onClick={() =>
              start(async () => {
                const r = await runImport(csv!);
                setMsg(r.ok ? { ok: true, text: t.importDone } : { ok: false, text: r.error });
                if (r.ok) {
                  setSummary(null);
                  setCsv(null);
                  router.refresh();
                }
              })
            }
          >
            {t.importRun}
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-muted">{t.importIntro}</p>
          <Button variant="secondary" className="self-start" onClick={() => input.current?.click()}>
            {t.importChoose}
          </Button>
          <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" tabIndex={-1} onChange={(e) => pick(e.currentTarget.files?.[0])} />
          {name && <p className="font-medium break-all">{name}</p>}
          {summary && <p>{fill(t.importSummary, { newProducts: summary.newProducts, updatedProducts: summary.updatedProducts, newUnits: summary.newUnits, updatedUnits: summary.updatedUnits })}</p>}
          {summary?.errors.length ? (
            <ul role="alert" className="flex list-disc flex-col gap-1 pl-5 text-danger">
              {summary.errors.slice(0, 20).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : null}
          {msg && (
            <p role="status" className={msg.ok ? "font-medium text-success" : "font-medium text-danger"}>
              {msg.text}
            </p>
          )}
        </div>
      </Sheet>
    </>
  );
}
