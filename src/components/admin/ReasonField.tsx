"use client";

import { useId, useState } from "react";
import { FieldShell, inputClass } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { useMessages } from "@/i18n/client";
import { cn } from "@/lib/cn";

const OTHER = "other";

/**
 * Why something is done: staff pick a ready reason, and write their own only under "Other"
 * (owner, 25 Dec 2026). The value is always the plain text that is saved, so an empty "Other"
 * counts as no reason. The lists are in the language file (admin.reasons).
 */
export function ReasonField({ label, hint, reasons, value, onChange, optional = false, none, multiline = false }: { label: string; hint?: string; reasons: readonly string[]; value: string; onChange: (reason: string) => void; optional?: boolean; /** First line of an optional list. */ none?: string; multiline?: boolean }) {
  const m = useMessages().admin.reasons;
  const id = useId();
  const [other, setOther] = useState(false);
  // Words that are not on the list (kept on this phone from before) also belong under "Other".
  const writing = other || (value !== "" && !reasons.includes(value));
  const own = { value, "aria-label": m.write, placeholder: m.write, maxLength: 300, autoFocus: other };
  return (
    <FieldShell id={id} label={label} hint={hint} optional={optional}>
      <Select
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        value={writing ? OTHER : value}
        onChange={(e) => {
          setOther(e.currentTarget.value === OTHER);
          onChange(e.currentTarget.value === OTHER ? "" : e.currentTarget.value);
        }}
      >
        <option value="" disabled={!optional}>
          {none ?? m.choose}
        </option>
        {reasons.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
        <option value={OTHER}>{m.other}</option>
      </Select>
      {writing &&
        (multiline ? (
          <textarea {...own} rows={3} className={cn(inputClass, "py-2")} onChange={(e) => onChange(e.currentTarget.value)} />
        ) : (
          <input {...own} className={inputClass} onChange={(e) => onChange(e.currentTarget.value)} />
        ))}
    </FieldShell>
  );
}
