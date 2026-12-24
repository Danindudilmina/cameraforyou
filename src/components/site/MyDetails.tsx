"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { CircleAlert, CircleCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, TextField } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { displayPhone, normalizePhone } from "@/lib/booking/rules";
import { checkPhone, type ShownDetails } from "@/app/(site)/checkout/actions";
import { DETAILS_KEY as STORE, detailsChanged, onDetailsChange } from "./details-store";
import { bringSavedBack } from "./saved-store";

/*
 * "Your details" on Account (owner, 20 Dec 2026). Still no login (owner decision 16 Dec): the details
 * are kept on this phone only, in the same place checkout keeps them, so booking is quicker next time.
 * The number comes first, as in checkout (owner, 24 Dec 2026): one we know needs nothing more, a new
 * one also gives a name, and an email or WhatsApp updates. Only the number is sent, to check it; the
 * rest when they book. Anyone can type a number, so a known one shows masked details, never bookings.
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
type Details = { fullName: string; phone: string; email: string; whatsapp: boolean; known?: boolean; shown?: ShownDetails };
/** "phone": only the number. "new": a number we don't know. "edit": everything. */
type Stage = "phone" | "new" | "edit";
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

/** `listed`: the server remembers this device's number, so its bookings are listed. */
export function MyDetails({ hasBookings, listed }: { hasBookings: boolean; listed: boolean }) {
  const t = useMessages().account.details;
  const errors = useMessages().checkout.details.errors;
  const [saved, setSaved] = useState<Details | null>(null);
  const [form, setForm] = useState<Details>(empty);
  /** The open form; null shows the saved details. With nothing saved, the number is always asked. */
  const [open, setOpen] = useState<Stage | null>(null);
  /** The number that needs no new check: found to be new, or saved before. */
  const [checked, setChecked] = useState("");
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

  // Recognised at checkout, or hidden so far on a device that has bookings now: ask again, once per
  // visit, what we may show. It is in full once this turns out to be their own device.
  const asked = useRef("");
  const missing = saved?.known && !saved.fullName && (!saved.shown || !listed || (!saved.shown.full && hasBookings)) ? saved : null;
  useEffect(() => {
    if (!missing || asked.current === missing.phone) return;
    asked.current = missing.phone;
    void checkPhone(missing.phone)
      .then((r) => {
        if (!r.ok || !r.known) return;
        const next = { ...missing, shown: r.known };
        try {
          localStorage.setItem(STORE, JSON.stringify(next));
        } catch {}
        setSaved(next);
      })
      .catch(() => {});
  }, [missing]);

  // The form goes away after saving: move to the message that replaces it.
  useEffect(() => {
    if (justSaved) done.current?.focus({ preventScroll: true });
  }, [justSaved]);

  if (!ready) return null;

  const nameError = (x: string) => (x.trim().length < 3 ? errors.name : null);
  const phoneError = (x: string) => (normalizePhone(x) ? null : errors.phone);
  const emailError = (x: string) => (!x.trim() || EMAIL.test(x.trim()) ? null : errors.email);
  // One of the two, so there is a way to reach them (the server asks for it too).
  const reachError = !form.email.trim() && !form.whatsapp ? errors.reach : null;

  const stage: Stage | null = open ?? (saved ? null : "phone");

  const openForm = (at: Stage | null, from: Details) => {
    setForm(from);
    setChecked(at === "edit" ? (normalizePhone(from.phone) ?? "") : "");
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

    if (stage === "phone" || number !== checked) {
      start(async () => {
        try {
          const r = await checkPhone(number);
          if (!r.ok) return setFailed(r.error);
          bringSavedBack(r.tag);
          if (r.known) return keep({ ...empty, phone, known: true, shown: r.known });
          setChecked(number);
          if (stage !== "phone") return save(phone);
          setForm({ ...form, phone });
          setTried(false);
          setOpen("new");
        } catch {
          setFailed(t.checkFailed);
        }
      });
      return;
    }
    save(phone);
  };

  const save = (phone: string) => {
    const email = form.email.trim().toLowerCase();
    if (nameError(form.fullName) || emailError(email) || reachError) return;
    keep({ fullName: form.fullName.trim(), phone, email, whatsapp: form.whatsapp });
  };

  if (stage) {
    const full = stage !== "phone";
    return (
      <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <UserRound aria-hidden className="size-5" />
          {stage === "edit" ? t.editTitle : t.title}
        </h2>
        <p className="text-muted" role={stage === "new" ? "status" : undefined}>
          {{ phone: t.start, new: t.newText, edit: t.onThisPhone }[stage]}
        </p>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {/* First in checkout too. It can still be corrected later: a changed number is checked again on saving. */}
          <TextField
            label={t.phone}
            hint={stage === "phone" ? t.startHelp : undefined}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            autoFocus={open === "phone"}
            readOnly={pending}
            value={form.phone}
            onChange={(e) => {
              setForm({ ...form, phone: e.target.value });
              setFailed(null);
            }}
            validate={phoneError}
            error={failed ?? (tried ? phoneError(form.phone) : null)}
          />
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
          {full && (
            <TextField
              label={t.email}
              hint={t.emailHelp}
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
          )}
          {full && (
            <div className="flex flex-col">
              <Checkbox
                label={
                  <span className="flex flex-col">
                    <span className="font-medium">{t.whatsapp}</span>
                    <span className="text-sm text-muted">{t.whatsappHelp}</span>
                  </span>
                }
                checked={form.whatsapp}
                onChange={(e) => setForm({ ...form, whatsapp: e.target.checked })}
                aria-invalid={tried && reachError ? true : undefined}
                aria-describedby={tried && reachError ? "cfy-my-reach" : undefined}
              />
              {tried && reachError && (
                <p id="cfy-my-reach" role="alert" className="flex items-start gap-2 font-medium text-danger">
                  <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
                  {reachError}
                </p>
              )}
            </div>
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
  const yesNo = (on: boolean) => (on ? t.yes : t.no);
  const rows: [string, string][] = [
    [t.name, known ? (saved.shown?.name ?? "") : saved.fullName],
    [t.phone, shownPhone],
    [t.emailShort, known ? (saved.shown?.email ?? "") : saved.email],
    [t.whatsappShort, known ? (saved.shown ? yesNo(saved.shown.whatsapp) : "") : saved.fullName ? yesNo(saved.whatsapp) : ""],
  ];

  return (
    <section className="flex flex-col gap-3">
      {/* The line height stays that of a plain heading, so it lines up with "Saved gear" beside it. */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{t.title}</h2>
        <button
          type="button"
          aria-label={known ? undefined : t.editLabel}
          onClick={() => openForm(saved.fullName ? "edit" : "phone", saved)}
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
        {/* The same rows for everyone, also what this phone doesn't know yet (owner, 24 Dec). A known number shows them in full on their own device, masked elsewhere. */}
        {rows.map(([k, v]) => (
          <div key={k} className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
            <dt className="text-muted">{k}</dt>
            <dd className={v ? "font-medium break-all tabular" : "text-muted"}>{v || t.notAdded}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted">{known ? [t.knownText, saved.shown && !saved.shown.full && t.hidden].filter(Boolean).join(" ") : saved.fullName ? t.onThisPhone : t.partial}</p>
    </section>
  );
}
