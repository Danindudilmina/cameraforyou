"use client";

import { useActionState } from "react";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { createOwner, type FormState } from "../actions";

export function SetupForm() {
  const t = useMessages().admin.setup;
  const [state, action, pending] = useActionState<FormState, FormData>(createOwner, null);
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-5">
      {state?.error && (
        <p role="alert" className="flex items-start gap-2 rounded-card border border-danger/40 bg-surface p-3 font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {state.error}
        </p>
      )}
      <TextField label={t.fullName} name="fullName" autoComplete="name" autoCapitalize="words" error={fe.fullName} />
      <TextField label={t.email} name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" error={fe.email} />
      <TextField
        label={t.password}
        hint={t.passwordHint}
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={12}
        error={fe.password}
      />
      <TextField label={t.code} hint={t.codeHint} name="code" autoComplete="off" autoCapitalize="none" spellCheck={false} error={fe.code} />
      <Button type="submit" size="lg" loading={pending} loadingLabel={t.submit}>
        {t.submit}
      </Button>
    </form>
  );
}
