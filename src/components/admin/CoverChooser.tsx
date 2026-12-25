"use client";

import { useState, useTransition } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { noCover, useCover as approveCover } from "@/app/admin/(app)/gear/cover-actions";
import { useMessages } from "@/i18n/client";
import { fill, plural } from "@/i18n/fill";
import type { CoverOption } from "@/lib/catalogue/covers";

export type CoverChoice = { id: string; name: string; options: (CoverOption & { src: string })[] };

/** Photos found for gear without one: one item at a time, and nothing is shown to customers until "Use this". */
export function CoverChooser({ items }: { items: CoverChoice[] }) {
  const t = useMessages().admin.gear.covers;
  const [n, setN] = useState(0);
  const [error, setError] = useState(false);
  const [busy, start] = useTransition();
  const [doing, setDoing] = useState<"use" | "none" | null>(null);
  const item = items[0];
  if (!item) return null;
  const i = n % item.options.length;
  const o = item.options[i];

  const run = (what: "use" | "none") => {
    setError(false);
    setDoing(what);
    start(async () => {
      const r = await (what === "use" ? approveCover(item.id, o.path) : noCover(item.id)).catch(() => ({ ok: false }));
      if (r.ok) setN(0);
      else setError(true);
      setDoing(null);
    });
  };

  return (
    <section aria-labelledby="covers-title" className="overflow-hidden rounded-card border border-line bg-surface">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line px-3 py-2 sm:px-4">
        <h2 id="covers-title" className="text-xl font-bold">
          {t.title}
        </h2>
        <p className="text-sm text-muted tabular">{plural(t.left, items.length)}</p>
      </div>
      <div className="grid gap-3 p-3 sm:grid-cols-2 sm:gap-4 sm:p-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={o.src} src={o.src} alt={fill(t.alt, { name: item.name, n: i + 1 })} width={960} height={720} className="aspect-[4/3] w-full rounded border border-line bg-white object-contain" />
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-col gap-0.5" aria-live="polite">
            <p className="font-semibold">{item.name}</p>
            <p className="text-sm text-muted tabular">{fill(t.option, { n: i + 1, total: item.options.length })}</p>
            {o.note && <p className="text-sm">{o.note}</p>}
            <p className="text-sm break-words text-muted">
              {o.creator ? `${o.creator}, ` : ""}
              {o.licence}
            </p>
            <a href={o.source} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-1.5 self-start text-sm underline underline-offset-4">
              <ExternalLink aria-hidden className="size-4" />
              {t.source}
            </a>
          </div>
          <div className="flex flex-col gap-2 sm:mt-auto">
            <Button variant="secondary" onClick={() => run("use")} loading={busy && doing === "use"} disabled={busy && doing !== "use"} className="w-full border-2">
              {t.use}
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setN(i + 1)} disabled={busy || item.options.length < 2} className="border-line">
                {t.next}
              </Button>
              <Button variant="secondary" onClick={() => run("none")} loading={busy && doing === "none"} disabled={busy && doing !== "none"} className="border-line">
                {t.none}
              </Button>
            </div>
            <p className="text-sm text-muted">{t.help}</p>
            {error && (
              <p role="alert" className="font-medium text-danger">
                {t.failed}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
