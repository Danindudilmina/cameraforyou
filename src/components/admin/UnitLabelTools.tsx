"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Printer, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ReasonField } from "@/components/admin/ReasonField";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { markFound, replaceLabel, reportLost } from "@/app/admin/(app)/units/actions";

/** Label and lost-or-stolen tools on a unit's page. Replacing and reporting are owner-only. */
export function UnitLabelTools({ unitId, shortCode, isOwner, lost }: { unitId: string; shortCode: string; isOwner: boolean; lost: { when: string; reason: string | null } | null }) {
  const t = useMessages().admin;
  const router = useRouter();
  const [open, setOpen] = useState<"replace" | "lost" | null>(null);
  const [why, setWhy] = useState("");
  // Each form has its own list of reasons, so a choice never carries over.
  const toggle = (form: "replace" | "lost") => {
    setWhy("");
    setOpen(open === form ? null : form);
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const run = async (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string) => {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      if (!r.ok) return setError(r.error);
      setOpen(null);
      setWhy("");
      setNote(done);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <p>
        {t.labels.shortCode}: <span className="text-xl font-bold tabular">{shortCode}</span>
      </p>
      {lost && (
        <div role="alert" className="flex flex-col gap-1 rounded-card border border-danger/30 bg-danger-tint p-3 text-danger">
          <p className="flex items-center gap-2 font-semibold">
            <CircleAlert aria-hidden className="size-5" />
            {fill(t.lost.reported, { when: lost.when })}
          </p>
          {lost.reason && <p className="text-ink">{lost.reason}</p>}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <a href={`/admin/labels?unit=${unitId}`} className="flex min-h-11 items-center gap-2 rounded-card border border-ink px-4 font-semibold hover:bg-hover">
          <Printer aria-hidden className="size-5" />
          {t.labels.print}
        </a>
        {isOwner && (
          <Button variant="secondary" onClick={() => toggle("replace")} aria-expanded={open === "replace"}>
            <RefreshCw aria-hidden className="size-5" />
            {t.labels.replace}
          </Button>
        )}
        {isOwner &&
          (lost ? (
            <Button variant="secondary" loading={busy} onClick={() => void run(() => markFound(unitId), t.lost.foundDone)}>
              {t.lost.found}
            </Button>
          ) : (
            <Button variant="danger" onClick={() => toggle("lost")} aria-expanded={open === "lost"}>
              <CircleAlert aria-hidden className="size-5" />
              {t.lost.report}
            </Button>
          ))}
      </div>
      {open && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">{open === "replace" ? t.labels.replaceHint : t.lost.hint}</p>
          <ReasonField key={open} label={open === "replace" ? t.labels.replaceReason : t.lost.reason} reasons={open === "replace" ? t.reasons.newLabel : t.reasons.lost} value={why} onChange={(v) => { setWhy(v); setError(null); }} />
          <Button
            variant={open === "lost" ? "danger" : "primary"}
            className="self-start"
            loading={busy}
            onClick={() => void run(() => (open === "replace" ? replaceLabel(unitId, why) : reportLost(unitId, why)), open === "replace" ? t.labels.replaced : t.lost.report)}
          >
            {open === "replace" ? t.labels.replace : t.lost.report}
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
      {note && <p role="status" className="font-medium text-success">{note}</p>}
    </section>
  );
}
