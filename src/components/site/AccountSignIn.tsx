"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { accountSendCode, accountVerify } from "@/app/(site)/account/actions";

export function AccountSignIn() {
  const t = useMessages().checkout.details;
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          if (!sent) {
            const r = await accountSendCode(email);
            if (!r.ok) return setError(r.error);
            setSent(true);
            setDevCode(r.devCode ?? null);
          } else {
            const r = await accountVerify(email, code);
            if (r && !r.ok) setError(r.error);
          }
        });
      }}
    >
      <TextField label={t.email} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} readOnly={sent} />
      {sent && (
        <>
          <p role="status">{fill(t.codeSent, { email })}</p>
          {devCode && <p className="rounded bg-info/10 p-2 text-sm text-info">{fill(t.devCode, { code: devCode })}</p>}
          <TextField
            label={t.code}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={10}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 10))}
            className="text-xl tracking-[0.3em] tabular"
          />
          <button type="button" className="min-h-11 self-start font-medium underline underline-offset-4" onClick={() => { setSent(false); setCode(""); }}>
            {t.changeEmail}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" loading={pending} disabled={sent && code.length < 6}>
        {sent ? t.verify : t.sendCode}
      </Button>
    </form>
  );
}
