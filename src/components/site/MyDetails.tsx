"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { CircleCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, TextField } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { displayPhone, normalizePhone } from "@/lib/booking/rules";
import { checkPhone } from "@/app/(site)/checkout/actions";
import { DETAILS_KEY as STORE, detailsChanged, onDetailsChange } from "./details-store";

/*
 * "Your details" on Account (owner, 20 Dec 2026). Still no login (owner decision 16 Dec): the details
 * are kept on this phone only, in the same place checkout keeps them, so booking is quicker next time.
 * The number comes first, as in checkout (owner, 24 Dec 2026): one we know needs nothing more, a new
 * one also gives name and email. Only the number is sent, to check it; the rest when they book.
 * A known number says "Welcome back" and nothing else: anyone can type a number, so it never shows
 * a name, an email or bookings.
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
type Details = { fullName: string; phone: string; email: string; whatsapp: boolean; known?: boolean };
/** "phone": only the number. "new": a number we don't know. "email": known, but no email yet. "edit": everything. */
type Stage = "phone" | "new" | "email" | "edit";
const empty: Details = { fullName: "", phone: "", email: "", whatsapp: false };

function read(): Details | null {
  try {
    const d = JSON.parse(localStorage.getItem(STORE) ?? "null") as Partial<Details> | null;
    if (!d?.phone && !d?.fullName) return null;
    return { ...empty, ...d, whatsapp: d.whatsapp === true, known: d.known === true };
  } catch {
    return null;
  }
}

export function MyDetails({ hasBookings }: { hasBookings: boolean }) {
  const t = useMessages().account.details;
  const errors = useMessages().checkout.details.errors;
  const [saved, setSaved] = useState<Details | null>(null);
  const [form, setForm] = useState<Details>(empty);
  /** The open form; null shows the saved details. With nothing saved, the number is always asked. */
  const [open, setOpen] = useState<Stage | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const done = useRef<HTMLParagraphElement>(null);
  const [ready, setReady] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(read());
    setReady(true);
    // Cleared with "Remove your details": show it at once.
    return onDetailsChange(() => {
      const now = read();
      setSaved(now);
      if (!now) {
        setForm(empty);
        setOpen(null);
        setFailed(null);
        setTried(false);
        setJustSaved(false);
      }
    });
  }, []);

  // The form goes away after saving: move to the message that replaces it.
  useEffect(() => {
    if (justSaved) done.current?.focus({ preventScroll: true });
  }, [justSaved]);

  if (!ready) return null;

  const nameError = (x: string) => (x.trim().length < 3 ? errors.name : null);
  const phoneError = (x: string) => (normalizePhone(x) ? null : errors.phone);
  const emailError = (x: string) => (EMAIL.test(x.trim()) ? null : errors.email);

  const stage: Stage | null = open ?? (saved ? null : "phone");

  const openForm = (at: Stage | null, from: Details) => {
    setForm(from);
    setOpen(at);
    setTried(false);
    setFailed(null);
    setJustSaved(false);
  };

  const keep = (next: Details) => {
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
    } catch {}
    setSaved(next);
    detailsChanged();
    openForm(null, empty);
    setJustSaved(true);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pending) return;
    setTried(true);
    setFailed(null);
    const number = normalizePhone(form.phone);
    if (!number) return;
    // Sri Lankan numbers are kept as 07x xxx xxxx, the way people write them.
    const phone = displayPhone(number);
    const email = form.email.trim().toLowerCase();

    if (stage === "phone") {
      start(async () => {
        try {
          const r = await checkPhone(number);
          if (!r.ok) return setFailed(r.error);
          if (r.known && !r.needsEmail) return keep({ ...empty, phone, known: true });
          setForm({ ...form, phone });
          setTried(false);
          setOpen(r.known ? "email" : "new");
        } catch {
          setFailed(t.checkFailed);
        }
      });
      return;
    }
    if (emailError(email)) return;
    if (stage === "email") return keep({ ...empty, phone, email, known: true });
    if (nameError(form.fullName)) return;
    keep({ fullName: form.fullName.trim(), phone, email, whatsapp: form.whatsapp });
  };

  if (stage) {
    const full = stage === "new" || stage === "edit";
    const numberFixed = stage === "new" || stage === "email";
    return (
      <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <UserRound aria-hidden className="size-5" />
          {stage === "edit" ? t.editTitle : t.title}
        </h2>
        <p className="text-muted" role={numberFixed ? "status" : undefined}>
          {{ phone: t.start, new: t.newText, email: t.needEmail, edit: t.onThisPhone }[stage]}
        </p>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {/* First in checkout too. After the check it is locked, so a mistyped number is easy to notice and change. */}
          <TextField
            label={t.phone}
            hint={stage === "phone" ? t.startHelp : undefined}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            autoFocus={open === "phone"}
            readOnly={numberFixed || pending}
            value={form.phone}
            onChange={(e) => {
              setForm({ ...form, phone: e.target.value });
              setFailed(null);
            }}
            validate={phoneError}
            error={failed ?? (tried ? phoneError(form.phone) : null)}
          />
          {numberFixed && (
            <button type="button" onClick={() => openForm("phone", form)} className="-mt-2 flex min-h-11 items-center self-start font-medium underline underline-offset-4">
              {t.changeNumber}
            </button>
          )}
          {full && (
            <TextField
              label={t.name}
              autoComplete="name"
              autoFocus
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              validate={nameError}
              error={tried ? nameError(form.fullName) : null}
            />
          )}
          {stage !== "phone" && (
            <TextField
              label={t.email}
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus={stage === "email"}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              validate={emailError}
              error={tried ? emailError(form.email) : null}
            />
          )}
          {full && (
            <Checkbox
              label={
                <span className="flex flex-col">
                  <span className="font-medium">{t.whatsapp}</span>
                  <span className="text-sm text-muted">{t.whatsappHelp}</span>
                </span>
              }
              checked={form.whatsapp}
              onChange={(e) => setForm({ ...form, whatsapp: e.target.checked })}
            />
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="submit" size="lg" loading={pending}>
              {stage === "phone" ? t.continue : t.save}
            </Button>
            {/* Nothing to go back to when the number is asked for the first time. */}
            {(saved || stage !== "phone") && (
              <Button type="button" variant="ghost" disabled={pending} onClick={() => openForm(null, empty)}>
                {t.cancel}
              </Button>
            )}
          </div>
        </form>
      </section>
    );
  }
  if (!saved) return null;

  const shownPhone = saved.phone && (normalizePhone(saved.phone) ? displayPhone(normalizePhone(saved.phone)!) : saved.phone);
  const known = saved.known && !saved.fullName;
  const rows: [string, string][] = known
    ? [[t.phone, shownPhone], ...(saved.email ? ([[t.email, saved.email]] as [string, string][]) : [])]
    : [
        [t.name, saved.fullName],
        [t.phone, shownPhone],
        [t.email, saved.email],
        [t.whatsappShort, saved.fullName && saved.email ? (saved.whatsapp ? t.yes : t.no) : ""],
      ];

  return (
    <section className="flex flex-col gap-3">
      {/* The line height stays that of a plain heading, so it lines up with "Saved gear" beside it. */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{t.title}</h2>
        <button
          type="button"
          aria-label={known ? undefined : t.editLabel}
          onClick={() => openForm(saved.fullName || saved.email ? (known ? "phone" : "edit") : "phone", saved)}
          className="-my-2 flex min-h-11 min-w-11 items-center justify-center rounded-card px-2 font-medium underline underline-offset-4 hover:bg-hover"
        >
          {known ? t.changeNumber : t.edit}
        </button>
      </div>
      {(justSaved || known) && (
        <p ref={done} tabIndex={-1} role="status" className="flex items-center gap-2 font-medium text-success outline-none">
          <CircleCheck aria-hidden className="size-5" />
          {known ? t.welcomeBack : t.saved}
        </p>
      )}
      <dl className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
        {/* Every row, also the ones this phone doesn't know yet (owner, 24 Dec). The line below says we may already have them. */}
        {rows.map(([k, v]) => (
          <div key={k} className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
            <dt className="text-muted">{k}</dt>
            <dd className={v ? "font-medium break-all tabular" : "text-muted"}>{v || t.notAdded}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted">{known ? `${t.knownText}${hasBookings ? "" : ` ${t.otherDevice}`}` : saved.fullName && saved.email ? t.onThisPhone : t.partial}</p>
    </section>
  );
}
