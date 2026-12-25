"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleAlert, CircleCheck, Copy, UserRound } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { formatDayTime } from "@/lib/format";
import { addStaff, newSetupLink, removeStaff, type StaffState } from "@/app/admin/(app)/staff/actions";

export type StaffRow = { id: string; name: string; email: string; role: "owner" | "staff"; lastSignIn: string | null; ready: boolean };

/** The one-time setup link, shown to the owner in case the email does not arrive. */
function LinkBox({ state }: { state: StaffState }) {
  const t = useMessages().admin.staff;
  const [copied, setCopied] = useState(false);
  if (!state?.link) return null;
  return (
    <div role="status" className="flex flex-col gap-2 rounded-card border border-success/30 bg-surface p-3">
      <p className="flex items-start gap-2 font-semibold text-success">
        <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
        {state.emailed ? t.linkEmailed : t.linkNotEmailed}
      </p>
      <p className="text-sm text-muted">{t.linkHelp}</p>
      <p className="rounded-card bg-off-white p-2 font-mono text-sm break-all">{state.link}</p>
      <Button
        variant="secondary"
        className="self-start"
        onClick={() => {
          void navigator.clipboard?.writeText(state.link!).then(() => setCopied(true));
        }}
      >
        {copied ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}
        {copied ? t.copied : t.copy}
      </Button>
    </div>
  );
}

function Person({ row }: { row: StaffRow }) {
  const t = useMessages().admin.staff;
  const router = useRouter();
  const [state, setState] = useState<StaffState>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, start] = useTransition();
  return (
    <li className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="flex min-w-0 flex-col">
          <span className="font-semibold">{row.name || row.email}</span>
          <span className="text-muted break-all">{row.email}</span>
          <span className="text-sm text-muted">{row.lastSignIn ? fill(t.lastSignIn, { when: formatDayTime(new Date(row.lastSignIn)) }) : t.neverSignedIn}</span>
        </span>
        <span className="flex flex-wrap gap-2">
          <StatusLabel tone="neutral" Icon={UserRound}>{row.role === "owner" ? t.roleOwner : t.roleStaff}</StatusLabel>
          {row.role === "staff" && <StatusLabel tone={row.ready ? "success" : "info"}>{row.ready ? t.ready : t.waiting}</StatusLabel>}
        </span>
      </div>
      {row.role === "staff" && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" loading={busy && !confirming} onClick={() => start(async () => setState(await newSetupLink(row.id)))}>
            {t.newLink}
          </Button>
          {!confirming ? (
            <Button variant="danger" onClick={() => setConfirming(true)}>
              {t.remove}
            </Button>
          ) : (
            <Button
              variant="danger"
              loading={busy}
              onClick={() =>
                start(async () => {
                  const r = await removeStaff(row.id);
                  setState(r);
                  setConfirming(false);
                  router.refresh();
                })
              }
            >
              {fill(t.removeConfirm, { name: row.name || row.email })}
            </Button>
          )}
        </div>
      )}
      {row.role === "staff" && <p className="text-sm text-muted">{t.newLinkHelp}</p>}
      {state?.error && (
        <p role="alert" className="flex items-start gap-2 font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {state.error}
        </p>
      )}
      <LinkBox state={state} />
    </li>
  );
}

export function StaffManager({ rows }: { rows: StaffRow[] }) {
  const t = useMessages().admin.staff;
  const [state, action, pending] = useActionState<StaffState, FormData>(addStaff, null);
  return (
    <div className="grid gap-4 md:grid-cols-2 md:items-start md:gap-6">
      <ul className="flex min-w-0 flex-col gap-3">
        {rows.map((r) => (
          <Person key={r.id} row={r} />
        ))}
      </ul>
      <section className="flex min-w-0 flex-col gap-4 rounded-card border border-line bg-surface p-4">
        <h2 className="text-xl font-bold">{t.addTitle}</h2>
        <p className="text-muted">{t.addIntro}</p>
        <form action={action} className="flex flex-col gap-4">
          <TextField label={t.name} name="fullName" autoComplete="off" hint={t.nameHint} error={state?.fieldErrors?.fullName} />
          <TextField label={t.email} name="email" type="email" inputMode="email" autoCapitalize="none" autoComplete="off" hint={t.emailHint} error={state?.fieldErrors?.email} />
          {state?.error && (
            <p role="alert" className="flex items-start gap-2 font-medium text-danger">
              <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
              {state.error}
            </p>
          )}
          <Button type="submit" size="lg" loading={pending} loadingLabel={t.add}>
            {t.add}
          </Button>
        </form>
        <LinkBox state={state} />
      </section>
    </div>
  );
}
