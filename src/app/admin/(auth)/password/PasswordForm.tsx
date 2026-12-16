"use client";

import { useActionState } from "react";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { setNewPassword, type ResetState } from "../reset-actions";

export function PasswordForm() {
  const t = useMessages().admin.reset;
  const [state, action, pending] = useActionState<ResetState, FormData>(setNewPassword, null);
  return (
    <form action={action} className="flex flex-col gap-5">
      {state?.error && (
        <p role="alert" className="flex items-start gap-2 rounded-card border border-danger/40 bg-surface p-3 font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {state.error}
        </p>
      )}
      <TextField label={t.newPassword} hint={t.newHint} name="password" type="password" autoComplete="new-password" error={state?.fieldErrors?.password} />
      <TextField label={t.confirm} name="confirm" type="password" autoComplete="new-password" error={state?.fieldErrors?.confirm} />
      <Button type="submit" size="lg" loading={pending} loadingLabel={t.save}>
        {t.save}
      </Button>
    </form>
  );
}
