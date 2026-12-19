"use client";

import { useEffect, useState, useTransition } from "react";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Checkbox, TextField } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { normalizePhone } from "@/lib/booking/rules";
import { checkPhone, startCheckout, type DetailsInput } from "@/app/(site)/checkout/actions";

const STORE = "cfy_details";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Form = Required<DetailsInput>;

/**
 * Details step (owner decision, 19 Dec 2026): the WhatsApp number first. A number we know goes
 * straight to Review; a new one also asks for a name, optional email and WhatsApp consent
 * (unticked by default). What is typed is kept on this phone, so coming back never loses it.
 */
export function DetailsForm({ place }: { place: string }) {
  const t = useMessages().checkout;
  const d = t.details;
  const [v, setV] = useState<Form>({ fullName: "", phone: "", email: "", whatsapp: false, purpose: "", note: "" });
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  /** "phone": only the number so far. "new": a number we don't know yet, so more fields. */
  const [stage, setStage] = useState<"phone" | "new">("phone");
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
    if (error?.field === k || (k === "whatsapp" && error?.field === "whatsapp") || (k === "email" && error?.field === "whatsapp")) setError(null);
  };

  const fieldError = (f: string) => (error?.field === f ? error.text : null);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!normalizePhone(v.phone)) return setError({ text: d.errors.phone, field: "phone" });
    start(async () => {
      if (stage === "phone") {
        const known = await checkPhone(v.phone);
        if (!known.ok) return setError({ text: known.error, field: "phone" });
        if (!known.known) return setStage("new");
      }
      const r = await startCheckout(v);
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
        readOnly={stage === "new"}
        onChange={(e) => set("phone", e.target.value)}
        validate={(x) => (normalizePhone(x) ? null : d.errors.phone)}
        error={fieldError("phone")}
      />
      {stage === "new" && (
        <>
          <button type="button" onClick={() => (setStage("phone"), setError(null))} className="-mt-2 flex min-h-11 items-center self-start font-medium underline underline-offset-4">
            {d.changeNumber}
          </button>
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
          <TextField
            label={d.email}
            hint={d.emailHelp}
            optional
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
      <div className="flex flex-col gap-1.5">
        <span className="font-medium">{d.location}</span>
        <span className="flex min-h-12 items-center rounded-card bg-off-white px-3">{place}</span>
      </div>

      {error && !error.field && (
        <p role="alert" className="flex items-start gap-2 font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {error.text}
        </p>
      )}

      <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-surface px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <Button type="submit" size="lg" loading={pending}>
          {d.continue}
        </Button>
      </div>
    </form>
  );
}
