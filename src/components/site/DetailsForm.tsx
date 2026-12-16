"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { TextField, FieldShell, inputClass } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { normalizePhone } from "@/lib/booking/rules";
import { continueSignedIn, sendCode, signOutCustomer, verifyAndStart, type DetailsInput } from "@/app/(site)/checkout/actions";

const STORE = "cfy_details";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Props = {
  signedInEmail: string | null;
  initial: { fullName: string; phone: string };
  place: string;
};

/** Details step. What is typed is kept on this device, so going back never loses it. */
export function DetailsForm({ signedInEmail, initial, place }: Props) {
  const t = useMessages().checkout;
  const d = t.details;
  const [v, setV] = useState<DetailsInput>({ fullName: initial.fullName, phone: initial.phone, email: signedInEmail ?? "", purpose: "", note: "" });
  const [stage, setStage] = useState<"form" | "code">("form");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const [pending, start] = useTransition();
  const codeRef = useRef<HTMLInputElement>(null);

  // Bring back anything typed earlier on this device (after the first render, so server and browser match).
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE) ?? "null") as Partial<DetailsInput> | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setV((x) => ({ ...x, ...saved, ...(signedInEmail ? { email: signedInEmail } : {}), fullName: saved.fullName || x.fullName, phone: saved.phone || x.phone }));
    } catch {}
  }, [signedInEmail]);

  const set = (k: keyof DetailsInput, value: string) => {
    setV((x) => {
      const next = { ...x, [k]: value };
      try {
        sessionStorage.setItem(STORE, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const fieldError = (f: string) => (error?.field === f ? error.text : null);

  const run = (fn: () => Promise<{ ok: boolean; error?: string; field?: string; devCode?: string }>, after?: () => void) => {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) {
        setError({ text: r.error ?? t.notice.generic, field: r.field });
        return;
      }
      if (r.devCode) setDevCode(r.devCode);
      after?.();
    });
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (signedInEmail) return run(() => continueSignedIn(v));
    if (stage === "form") return run(() => sendCode(v), () => {
      setStage("code");
      setTimeout(() => codeRef.current?.focus(), 50);
    });
    return run(() => verifyAndStart(v, code));
  };

  const locked = stage === "code";

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {signedInEmail ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-card bg-off-white p-3 text-sm">
          <span>{fill(d.signedInAs, { email: signedInEmail })}</span>
          <button type="button" onClick={() => start(() => signOutCustomer())} className="min-h-11 font-medium underline underline-offset-4">
            {d.notYou}
          </button>
        </div>
      ) : (
        <p className="text-muted">{d.intro}</p>
      )}

      <TextField
        label={d.name}
        hint={d.nameHelp}
        autoComplete="name"
        value={v.fullName}
        onChange={(e) => set("fullName", e.target.value)}
        validate={(x) => (x.trim().length < 3 ? d.errors.name : null)}
        error={fieldError("fullName")}
        readOnly={locked}
      />
      <TextField
        label={d.phone}
        hint={d.phoneHelp}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        value={v.phone}
        onChange={(e) => set("phone", e.target.value)}
        validate={(x) => (normalizePhone(x) ? null : d.errors.phone)}
        error={fieldError("phone")}
        readOnly={locked}
      />
      {!signedInEmail && (
        <TextField
          label={d.email}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={v.email}
          onChange={(e) => set("email", e.target.value)}
          validate={(x) => (EMAIL.test(x.trim()) ? null : d.errors.email)}
          error={fieldError("email")}
          readOnly={locked}
        />
      )}
      <div className="flex flex-col gap-1.5">
        <span className="font-medium">{d.location}</span>
        <span className="flex min-h-12 items-center rounded-card bg-off-white px-3">{place}</span>
      </div>
      <TextField label={d.purpose} optional={false} required={false} value={v.purpose} onChange={(e) => set("purpose", e.target.value)} readOnly={locked} />
      <FieldShell id="cfy-note" label={d.note}>
        <textarea id="cfy-note" rows={3} className={cn(inputClass, "py-2")} value={v.note} onChange={(e) => set("note", e.target.value)} readOnly={locked} />
      </FieldShell>

      {stage === "code" && (
        <div className="flex flex-col gap-3 rounded-card border border-ink p-3">
          <p role="status">{fill(d.codeSent, { email: v.email })}</p>
          {devCode && <p className="rounded bg-info/10 p-2 text-sm text-info">{fill(d.devCode, { code: devCode })}</p>}
          <FieldShell id="cfy-code" label={d.code} error={fieldError("code")}>
            <input
              ref={codeRef}
              id="cfy-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={10}
              className={cn(inputClass, "text-xl tracking-[0.3em] tabular")}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 10))}
              aria-invalid={fieldError("code") ? true : undefined}
            />
          </FieldShell>
          <div className="flex flex-wrap gap-x-4">
            <button type="button" className="min-h-11 font-medium underline underline-offset-4" disabled={pending} onClick={() => run(() => sendCode(v))}>
              {d.resend}
            </button>
            <button
              type="button"
              className="min-h-11 font-medium underline underline-offset-4"
              onClick={() => {
                setStage("form");
                setCode("");
                setDevCode(null);
              }}
            >
              {d.changeEmail}
            </button>
          </div>
        </div>
      )}

      {error && !error.field && (
        <p role="alert" className="font-medium text-danger">
          {error.text}
        </p>
      )}

      <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-surface px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <Button type="submit" size="lg" loading={pending} disabled={stage === "code" && code.length < 6}>
          {signedInEmail ? d.continue : stage === "form" ? d.sendCode : d.verify}
        </Button>
      </div>
    </form>
  );
}
