"use client";

import { useState, useTransition } from "react";
import { CircleAlert } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { FEATURE_KEYS, type FeatureKey, type Features } from "@/lib/features-shared";
import { cn } from "@/lib/cn";
import { saveFeature } from "./actions";

/** Phase 6 switches. Each saves on its own straight away. Off = hidden from customers. */
export function FeatureSwitches({ features, hidden = [], canEdit }: { features: Features; /** Switches the database is not ready for yet. */ hidden?: FeatureKey[]; canEdit: boolean }) {
  const t = useMessages().admin.settings.features;
  const [state, setState] = useState(features);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function toggle(key: FeatureKey, on: boolean) {
    const before = state;
    setState({ ...state, [key]: on });
    setError(null);
    start(async () => {
      const r = await saveFeature(key, on);
      if (!r.ok) {
        setState(before);
        setError(r.error);
      }
    });
  }

  return (
    <section id="g-features" aria-labelledby="g-features-h" className="flex scroll-mt-32 flex-col gap-3">
      <h2 id="g-features-h" className="text-xl font-bold">
        {t.title}
      </h2>
      <p className="text-sm text-muted">{t.intro}</p>
      <ul className="divide-y divide-line rounded-card border border-line bg-surface">
        {FEATURE_KEYS.filter((key) => !hidden.includes(key)).map((key) => (
          <li key={key}>
            <label className={cn("flex min-h-14 items-center justify-between gap-4 px-4 py-3", canEdit && "cursor-pointer")}>
              <span className="flex flex-col">
                <span className="font-semibold">{t.items[key].label}</span>
                <span className="text-sm text-muted">{t.items[key].help}</span>
                <span className={cn("text-sm font-medium", state[key] ? "text-success" : "text-muted")}>{state[key] ? t.on : t.off}</span>
              </span>
              <input
                type="checkbox"
                role="switch"
                aria-checked={state[key]}
                checked={state[key]}
                disabled={!canEdit || pending}
                onChange={(e) => toggle(key, e.currentTarget.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden
                className={cn(
                  "relative h-7 w-12 shrink-0 rounded-full border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-magenta",
                  state[key] ? "border-magenta-dark bg-magenta-dark" : "border-muted bg-off-white",
                  "peer-disabled:opacity-60",
                )}
              >
                <span
                  className={cn(
                    "absolute top-0.5 size-5.5 rounded-full shadow-sm transition-transform motion-reduce:transition-none",
                    state[key] ? "translate-x-5.5 bg-white" : "translate-x-0.5 bg-muted",
                  )}
                />
              </span>
            </label>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="flex items-start gap-1.5 text-sm font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
    </section>
  );
}
