"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/Field";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { useMessages } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { saveTemplate, saveWaText } from "./actions";

type T = { subject: string; body: string };

export function TemplateEditor({
  id,
  label,
  to,
  placeholders,
  builtIn,
  edited,
  kind = "email",
}: {
  id: string;
  label: string;
  to: "customer" | "owner";
  placeholders: string[];
  builtIn: T;
  edited: T | null;
  kind?: "email" | "wa";
}) {
  const t = useMessages().admin.messagesEditor;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState<T>(edited ?? builtIn);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const save = (value: T) =>
    start(async () => {
      setMsg(null);
      const r =
        kind === "wa"
          ? await saveWaText(id, value.body)
          : await saveTemplate(id, value.subject, value.body);
      setMsg(r.ok ? { ok: true, text: t.saved } : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    });
  return (
    <section className="rounded-card border border-line bg-surface">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex min-h-13 w-full items-center gap-3 px-4 text-left"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">{label}</span>
          <span className="text-sm text-muted">
            {kind === "wa"
              ? t.waToCustomer
              : to === "owner"
                ? t.toYou
                : t.toCustomer}
          </span>
        </span>
        {edited && <StatusLabel tone="info">{t.edited}</StatusLabel>}
        <ChevronDown
          aria-hidden
          className={cn(
            "size-5 shrink-0 transition-transform motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </button>
      {open && (
        <div className="flex flex-col gap-3 border-t border-line p-4">
          {kind === "email" && (
            <label className="flex flex-col gap-1.5">
              <span className="font-medium">{t.subject}</span>
              <input
                className={inputClass}
                value={v.subject}
                onChange={(e) => setV({ ...v, subject: e.currentTarget.value })}
                maxLength={200}
              />
            </label>
          )}
          <label className="flex flex-col gap-1.5">
            <span className="font-medium">{t.body}</span>
            <textarea
              rows={8}
              className={cn(inputClass, "py-2")}
              value={v.body}
              onChange={(e) => setV({ ...v, body: e.currentTarget.value })}
              maxLength={5000}
            />
          </label>
          <p className="text-sm text-muted">
            {t.placeholders} {placeholders.map((p) => `{${p}}`).join(" ")}
          </p>
          <p className="text-sm text-muted">
            {kind === "wa" ? t.waHint : t.buttonHint}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button loading={pending} onClick={() => save(v)}>
              {t.save}
            </Button>
            {edited && (
              <Button
                variant="secondary"
                onClick={() => {
                  setV(builtIn);
                  save({ subject: "", body: "" });
                }}
              >
                {t.reset}
              </Button>
            )}
          </div>
          {msg && (
            <p
              role="status"
              className={
                msg.ok ? "font-medium text-success" : "font-medium text-danger"
              }
            >
              {msg.text}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
