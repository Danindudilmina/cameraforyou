"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, inputClass } from "@/components/ui/Field";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { FoldBox } from "@/components/ui/FoldBox";
import { Markdown } from "@/components/site/Markdown";
import { fillPolicy } from "@/lib/terms";
import { cn } from "@/lib/cn";
import { publishPolicy } from "./actions";

export function PolicyEditor(p: { kind: string; title: string; path: string; version: number; body: string; draft: boolean; placeholders: string | null; /** What fills the {words} with today's Settings. */ values: Record<string, string>; /** Ready wording to start from. */ suggested: string | null }) {
  const a = useMessages().admin.policiesEditor;
  const router = useRouter();
  const [body, setBody] = useState(p.body);
  const [checked, setChecked] = useState(!p.draft);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const changed = body.trim() !== p.body.trim() || checked === p.draft;
  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">{p.title}</h2>
        <StatusLabel tone={p.draft ? "info" : "success"}>{p.draft ? a.draft : a.checked}</StatusLabel>
      </div>
      <p className="text-sm text-muted">
        {fill(a.current, { version: p.version })}{" "}
        <a href={p.path} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 font-medium text-ink underline underline-offset-4">
          {a.view}
          <ExternalLink aria-hidden className="size-4" />
        </a>
      </p>
      {p.suggested && body.trim() !== p.suggested.trim() && (
        <div className="flex flex-col gap-1.5">
          <Button variant="secondary" className="self-start" onClick={() => (setBody(p.suggested!), setChecked(false))}>
            {a.suggested}
          </Button>
          <p className="text-sm text-muted">{a.suggestedNote}</p>
        </div>
      )}
      <label className="flex flex-col gap-1.5">
        <span className="font-medium">{a.wording}</span>
        <textarea rows={14} className={cn(inputClass, "py-2 font-mono text-sm")} value={body} onChange={(e) => setBody(e.currentTarget.value)} />
      </label>
      <p className="text-sm text-muted">{a.formatHint}</p>
      {p.placeholders && <p className="text-sm text-muted">{p.placeholders}</p>}
      <FoldBox title={a.preview}>
        <div className="flex flex-col gap-2 text-sm">
          <Markdown source={fillPolicy(body, p.values)} />
        </div>
      </FoldBox>
      <Checkbox label={a.lawyerBox} checked={checked} onChange={(e) => setChecked(e.currentTarget.checked)} />
      {changed && <p className="text-sm">{fill(a.willPublish, { version: p.version + 1 })}</p>}
      <Button
        className="self-start"
        disabled={!changed}
        loading={pending}
        onClick={() =>
          start(async () => {
            setMsg(null);
            const r = await publishPolicy(p.kind, body, checked);
            setMsg(r.ok ? { ok: true, text: fill(a.published, { version: r.version ?? "" }) } : { ok: false, text: r.error });
            if (r.ok) router.refresh();
          })
        }
      >
        {a.publish}
      </Button>
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={cn("flex items-start gap-1.5 font-medium", msg.ok ? "text-success" : "text-danger")}>
          {!msg.ok && <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />}
          {msg.text}
        </p>
      )}
    </section>
  );
}
