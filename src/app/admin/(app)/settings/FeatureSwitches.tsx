"use client";

import { useState, useTransition } from "react";
import { CircleAlert } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { FEATURE_KEYS, type FeatureKey, type Features } from "@/lib/features-shared";
import { cn } from "@/lib/cn";
import { FoldBox } from "@/components/ui/FoldBox";
import { fill } from "@/i18n/fill";
import { Switch } from "@/components/ui/Switch";
import { saveFeature } from "./actions";

/** Phase 6 switches. Each saves on its own straight away. Off = hidden from customers. */
export function FeatureSwitches({ features, canEdit }: { features: Features; canEdit: boolean }) {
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
    <FoldBox
      id="g-features"
      className="scroll-mt-44"
      title={<h2 className="text-xl font-bold">{t.title}</h2>}
      note={`${FEATURE_KEYS.map((k) => t.items[k].label).join(", ")} · ${fill(t.onCount, { n: FEATURE_KEYS.filter((k) => state[k]).length, total: FEATURE_KEYS.length })}`}
    >
      <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{t.intro}</p>
      <ul className="flex flex-col gap-4">
        {FEATURE_KEYS.map((key) => (
          <li key={key}>
            <label className={cn("flex items-center justify-between gap-4 rounded-card border border-line bg-surface p-4", canEdit && "cursor-pointer")}>
              <span className="flex flex-col gap-1">
                <span className="font-semibold">{t.items[key].label}</span>
                <span className="text-sm text-muted">{t.items[key].help}</span>
                <span className={cn("text-sm font-medium", state[key] ? "text-success" : "text-muted")}>{state[key] ? t.on : t.off}</span>
              </span>
              <Switch on={state[key]} disabled={!canEdit || pending} onChange={(on) => toggle(key, on)} />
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
      </div>
    </FoldBox>
  );
}
