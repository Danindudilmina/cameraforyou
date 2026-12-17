"use client";

import { useState, useTransition } from "react";
import { CircleAlert, Star } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/styles";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { REVIEW_MAX } from "@/lib/reviews";
import { submitReview } from "@/app/(site)/booking/actions";

/** "How was it?": 1 to 5 stars and an optional comment. The owner reads each one before it appears. */
export function ReviewForm({ code, k, firstName }: { code: string; k: string | null; firstName: string }) {
  const t = useMessages().reviews;
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  if (done) return <p className="rounded-card border border-line bg-surface p-4 font-medium">{t.thanks}</p>;

  return (
    <form
      className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        if (!rating) return setError(t.errors.rating);
        start(async () => {
          const r = await submitReview(code, k, rating, body);
          if (r.ok) setDone(true);
          else setError(r.error === "rating" ? t.errors.rating : t.errors.generic);
        });
      }}
    >
      <h2 className="text-xl font-bold">{t.title}</h2>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-medium">{t.stars}</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="relative flex size-12 cursor-pointer items-center justify-center rounded-card has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink">
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
              <Star aria-hidden className={cn("size-8", n <= rating ? "fill-magenta text-magenta" : "text-muted")} strokeWidth={1.75} />
              <span className="sr-only">{fill(t.starLabel, { n })}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1.5">
        <span className="font-medium">
          {t.comment} <span className="font-normal text-muted">{t.optional}</span>
        </span>
        <textarea className={`${inputClass} min-h-28 py-3`} value={body} maxLength={REVIEW_MAX} onChange={(e) => setBody(e.currentTarget.value)} />
      </label>
      <p className="text-sm text-muted">{fill(t.privacy, { name: firstName })}</p>
      {error && (
        <p role="alert" className="flex items-start gap-2 font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {error}
        </p>
      )}
      <Button type="submit" variant="secondary" loading={pending} loadingLabel={t.send}>
        {t.send}
      </Button>
    </form>
  );
}
