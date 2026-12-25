"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { requestReset, type ResetState } from "../reset-actions";

export function ForgotForm() {
  const t = useMessages().admin.reset;
  const [state, action, pending] = useActionState<ResetState, FormData>(requestReset, null);
  if (state?.sent)
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="flex items-start gap-2 rounded-card border border-success/30 bg-surface p-3 font-medium text-success">
          <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
          {t.sent}
        </p>
        <Link href="/admin/login" className="flex min-h-11 items-center font-semibold underline underline-offset-4">
          {t.back}
        </Link>
      </div>
    );
  return (
    <form action={action} className="flex flex-col gap-4">
      <TextField label={t.email} name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" error={state?.fieldErrors?.email} />
      <Button type="submit" size="lg" loading={pending} loadingLabel={t.send}>
        {t.send}
      </Button>
      <Link href="/admin/login" className="flex min-h-11 items-center self-start font-semibold underline underline-offset-4">
        {t.back}
      </Link>
    </form>
  );
}
