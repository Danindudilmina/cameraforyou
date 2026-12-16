"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { useMessages } from "@/i18n/client";
import { fill, plural } from "@/i18n/fill";
import { extensionQuote, requestExtension } from "@/app/(site)/booking/actions";

/** "Need it longer?": the customer picks a new return time, sees the extra price, and asks. */
export function ExtendRequest({ code, k, current, currentLabel }: { code: string; k: string | null; current: string; currentLabel: string }) {
  const e = useMessages().booking.extend;
  const generic = useMessages().checkout.notice.generic;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState(current);
  const [note, setNote] = useState("");
  const [quote, setQuote] = useState<{ text: string; free: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const why = (code: string) => (code === "tooLate" ? fill(e.tooLate, { when: currentLabel }) : code === "notFree" ? e.notFree : generic);

  const check = (v: string) =>
    start(async () => {
      setError(null);
      const r = await extensionQuote(code, k, v);
      if (!r.ok) return setQuote({ text: why(r.error), free: false });
      setQuote(r.free ? { text: fill(plural(e.price, r.days), { fee: r.fee }), free: true } : { text: e.notFree, free: false });
    });

  if (!open)
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {e.title}
      </Button>
    );
  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <h2 className="font-semibold">{e.title}</h2>
      <p className="text-muted">{e.intro}</p>
      <TextField
        label={e.newReturn}
        type="datetime-local"
        value={when}
        min={current}
        onChange={(ev) => {
          const v = ev.currentTarget.value;
          setWhen(v);
          setQuote(null);
          // Phone date pickers close without leaving the field, so check as soon as a full time is picked.
          if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) check(v);
        }}
      />
      {quote && (
        <p role="status" className={quote.free ? "font-medium tabular" : "flex items-start gap-1.5 font-medium text-danger"}>
          {!quote.free && <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />}
          {quote.text}
        </p>
      )}
      <TextField label={e.note} optional value={note} onChange={(ev) => setNote(ev.currentTarget.value)} />
      {error && (
        <p role="alert" className="flex items-start gap-1.5 font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {error}
        </p>
      )}
      <Button
        loading={pending}
        disabled={!quote?.free}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await requestExtension(code, k, when, note);
            if (!r.ok) return setError(why(r.error ?? ""));
            setOpen(false);
            router.refresh();
          })
        }
      >
        {e.send}
      </Button>
    </section>
  );
}
