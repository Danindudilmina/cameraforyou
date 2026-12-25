"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { signIn, type FormState } from "../actions";

export function LoginForm() {
  const t = useMessages().admin;
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, null);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.error && (
        <p role="alert" className="flex items-start gap-2 rounded-card border border-danger/40 bg-surface p-3 font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {state.error}
        </p>
      )}
      <TextField label={t.login.email} name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" />
      <TextField label={t.login.password} name="password" type="password" autoComplete="current-password" />
      <Button type="submit" size="lg" loading={pending} loadingLabel={t.login.submit}>
        {t.login.submit}
      </Button>
      <Link href="/admin/forgot" className="flex min-h-11 items-center self-start font-semibold underline underline-offset-4">
        {t.login.forgot}
      </Link>
    </form>
  );
}
