"use client";

import { useEffect, useState, useTransition } from "react";
import { CircleAlert, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, TextField } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { normalizePhone } from "@/lib/booking/rules";
import { DETAILS_KEY as STORE } from "./details-store";
import { bringSavedBack } from "./saved-store";
import { checkPhone, startCheckout, type DetailsInput } from "@/app/(site)/checkout/actions";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Form = Required<DetailsInput>;

/**
 * Details step (owner decision, 19 Dec 2026): the WhatsApp number first. A number we know goes
 * straight to Review; a new one also asks for a name, email (optional, owner 24 Dec 2026) and
 * WhatsApp consent (unticked by default); one of those two is needed. The number stays open to change
 * and is checked again if it was. What is typed is kept on this phone, so coming back never loses it.
 */
export function DetailsForm() {
  const t = useMessages().checkout;
  const d = t.details;
  const [v, setV] = useState<Form>({ fullName: "", phone: "", email: "", whatsapp: false, purpose: "", note: "" });
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  /** "phone": only the number so far. "new": a number we don't know yet. */
  const [stage, setStage] = useState<"phone" | "new">("phone");
  /** The number we last found to be new. */
  const [checked, setChecked] = useState("");
  const [pending, start] = useTransition();

  // Bring back what was typed before on this phone (after the first render, so server and browser match).
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "null") as Partial<Form> | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setV((x) => ({ ...x, ...saved, whatsapp: saved.whatsapp === true }));
    } catch {}
  }, []);

  const set = <K extends keyof Form>(k: K, value: Form[K]) => {
    setV((x) => {
      const next = { ...x, [k]: value };
      try {
        // Kept for the next booking too; what they shoot and notes are for this booking only.
        localStorage.setItem(STORE, JSON.stringify({ fullName: next.fullName, phone: next.phone, email: next.email, whatsapp: next.whatsapp }));
      } catch {}
      return next;
    });
    if (error?.field === k) setError(null);
  };

  const fieldError = (f: string) => (error?.field === f ? error.text : null);

  // Move to the field with the problem, so the message is never hidden below the screen edge.
  useEffect(() => {
    const el = error?.field ? document.querySelector<HTMLElement>(`form [aria-invalid="true"]`) : null;
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [error]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!normalizePhone(v.phone)) return setError({ text: d.errors.phone, field: "phone" });
    start(async () => {
      const number = normalizePhone(v.phone)!;
      let sent = v;
      if (stage === "phone" || number !== checked) {
        const r = await checkPhone(v.phone);
        if (!r.ok) return setError({ text: r.error, field: "phone" });
        bringSavedBack(r.tag);
        if (r.known) {
          // Nothing typed here changes the details of a number we know.
          sent = { ...v, fullName: "", email: "" };
          if (stage === "new" || !v.fullName) {
            // Account then says "Welcome back" instead of listing what this phone doesn't have.
            try {
              localStorage.setItem(STORE, JSON.stringify({ phone: v.phone, known: true, shown: r.known }));
            } catch {}
          }
        } else {
          setChecked(number);
          if (stage === "phone") return setStage("new");
        }
      }
      if (sent === v) {
        const email = v.email.trim();
        if (v.fullName.trim().length < 3) return setError({ text: d.errors.name, field: "fullName" });
        if (email && !EMAIL.test(email)) return setError({ text: d.errors.email, field: "email" });
        if (!email && !v.whatsapp) return setError({ text: d.errors.reach, field: "whatsapp" });
      }
      const r = await startCheckout(sent);
      if (!r.ok) setError({ text: r.error, field: r.field });
    });
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <p className="text-muted">{stage === "phone" ? d.phoneFirst : d.newHere}</p>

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
      />
      {stage === "new" && (
        <TextField
          label={d.name}
          hint={d.nameHelp}
          autoComplete="name"
          autoFocus
          value={v.fullName}
          onChange={(e) => set("fullName", e.target.value)}
          validate={(x) => (x.trim().length < 3 ? d.errors.name : null)}
          error={fieldError("fullName")}
        />
      )}
      {stage === "new" && (
        <TextField
          label={d.email}
          hint={d.emailHelp}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={v.email}
          onChange={(e) => set("email", e.target.value)}
          validate={(x) => (!x.trim() || EMAIL.test(x.trim()) ? null : d.errors.email)}
          error={fieldError("email")}
        />
      )}
      {stage === "new" && (
        <>
          <div className="flex flex-col">
            <Checkbox
              label={
                <span className="flex flex-col">
                  <span className="font-medium">{d.whatsapp}</span>
                  <span className="text-sm text-muted">{d.whatsappHelp}</span>
                </span>
              }
              checked={v.whatsapp}
              onChange={(e) => set("whatsapp", e.target.checked)}
              aria-invalid={fieldError("whatsapp") ? true : undefined}
              aria-describedby={fieldError("whatsapp") ? "cfy-reach-error" : undefined}
            />
            {fieldError("whatsapp") && (
              <p id="cfy-reach-error" role="alert" className="flex items-start gap-2 font-medium text-danger">
                <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
                {error!.text}
              </p>
            )}
          </div>
        </>
      )}
      <p className="flex items-start gap-2 text-sm text-muted">
        <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
        {t.firstBooking}
      </p>

      {error && !error.field && (
        <p role="alert" className="flex items-start gap-2 font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {error.text}
        </p>
      )}

      {/* 8px past the screen edge: some phone previews draw a stray magenta line along the bottom edge of this bar. */}
      <div data-fixed-bar className="border-line bg-surface max-sm:fixed max-sm:inset-x-0 max-sm:-bottom-2 max-sm:z-30 max-sm:border-t max-sm:px-4 max-sm:pt-2 max-sm:pb-[calc(8px+max(8px,var(--safe-bottom)))] sm:bg-transparent">
        <Button type="submit" size="lg" loading={pending}>
          {d.continue}
        </Button>
      </div>
    </form>
  );
}
