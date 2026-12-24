"use client";

import { useEffect, useState } from "react";
import { CircleCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, TextField } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { displayPhone, normalizePhone } from "@/lib/booking/rules";
import { DETAILS_KEY as STORE, detailsChanged, onDetailsChange } from "./details-store";

/*
 * "Your details" on Account (owner, 20 Dec 2026). Still no login (owner decision 16 Dec): the details
 * are kept on this phone only, in the same place checkout keeps them, so booking is quicker next time.
 * Nothing is sent to us until the customer books. A phone number never opens anyone's bookings.
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
type Details = { fullName: string; phone: string; email: string; whatsapp: boolean };
const empty: Details = { fullName: "", phone: "", email: "", whatsapp: false };

function read(): Details | null {
  try {
    const d = JSON.parse(localStorage.getItem(STORE) ?? "null") as Partial<Details> | null;
    if (!d?.phone && !d?.fullName) return null;
    return { ...empty, ...d, whatsapp: d.whatsapp === true };
  } catch {
    return null;
  }
}

export function MyDetails() {
  const t = useMessages().account.details;
  const errors = useMessages().checkout.details.errors;
  const [saved, setSaved] = useState<Details | null>(null);
  const [form, setForm] = useState<Details | null>(null);
  const [ready, setReady] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(read());
    setReady(true);
    // Cleared with "Clear my details from this device": show it at once.
    return onDetailsChange(() => {
      const now = read();
      setSaved(now);
      if (!now) setForm(null);
    });
  }, []);

  if (!ready) return null;

  const nameError = (x: string) => (x.trim().length < 3 ? errors.name : null);
  const phoneError = (x: string) => (normalizePhone(x) ? null : errors.phone);
  const emailError = (x: string) => (EMAIL.test(x.trim()) ? null : errors.email);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setTried(true);
    if (nameError(form.fullName) || phoneError(form.phone) || emailError(form.email)) return;
    const phone = normalizePhone(form.phone)!;
    // Sri Lankan numbers are kept as 07x xxx xxxx, the way people write them.
    const next = { fullName: form.fullName.trim(), phone: displayPhone(phone), email: form.email.trim().toLowerCase(), whatsapp: form.whatsapp };
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
    } catch {}
    setSaved(next);
    detailsChanged();
    setForm(null);
    setJustSaved(true);
  };

  if (form) {
    return (
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">{saved ? t.editTitle : t.signUpTitle}</h2>
        <p className="text-sm text-muted">{t.onThisPhone}</p>
        <form onSubmit={save} noValidate className="flex flex-col gap-4">
          <TextField
            label={t.name}
            autoComplete="name"
            autoFocus
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            validate={nameError}
            error={tried ? nameError(form.fullName) : null}
          />
          <TextField
            label={t.phone}
            hint={t.phoneHelp}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            validate={phoneError}
            error={tried ? phoneError(form.phone) : null}
          />
          <TextField
            label={t.email}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            validate={emailError}
            error={tried ? emailError(form.email) : null}
          />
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
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="submit" size="lg">
              {t.save}
            </Button>
            <Button type="button" variant="ghost" onClick={() => (setForm(null), setTried(false))}>
              {t.cancel}
            </Button>
          </div>
        </form>
      </section>
    );
  }

  if (!saved) {
    return (
      <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <UserRound aria-hidden className="size-5" />
          {t.newTitle}
        </h2>
        <p className="text-muted">{t.newText}</p>
        <Button className="self-start" onClick={() => setForm(empty)}>
          {t.signUp}
        </Button>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      {/* The line height stays that of a plain heading, so it lines up with "Saved gear" beside it. */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{t.title}</h2>
        <button
          type="button"
          aria-label={t.editLabel}
          onClick={() => (setForm(saved), setJustSaved(false))}
          className="-my-2 flex min-h-11 min-w-11 items-center justify-center rounded-card px-2 font-medium underline underline-offset-4 hover:bg-hover"
        >
          {t.edit}
        </button>
      </div>
      {justSaved && (
        <p role="status" className="flex items-center gap-2 font-medium text-success">
          <CircleCheck aria-hidden className="size-5" />
          {t.saved}
        </p>
      )}
      <dl className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
        {/* Every row, also the ones this phone doesn't know yet (owner, 24 Dec). The line below says we may already have them. */}
        {[
          [t.name, saved.fullName],
          [t.phone, saved.phone && (normalizePhone(saved.phone) ? displayPhone(normalizePhone(saved.phone)!) : saved.phone)],
          [t.email, saved.email],
          [t.whatsappShort, saved.fullName && saved.email ? (saved.whatsapp ? t.yes : t.no) : ""],
        ].map(([k, v]) => (
          <div key={k} className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
            <dt className="text-muted">{k}</dt>
            <dd className={v ? "font-medium break-all tabular" : "text-muted"}>{v || t.notAdded}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted">{saved.fullName && saved.email ? t.onThisPhone : t.partial}</p>
    </section>
  );
}
