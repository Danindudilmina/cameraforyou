"use client";

import { ProgressLenses } from "@/components/booking/LensRing";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";

/** Booking > Details > Review. ID is checked in person at pickup (owner decision, 19 Dec 2026). */
export function CheckoutSteps({ current }: { current: "details" | "review" }) {
  const t = useMessages();
  const keys = ["cart", "details", "review"] as const;
  const index = (keys as readonly string[]).indexOf(current);
  return (
    <ProgressLenses
      steps={keys.map((k) => ({ key: k, label: t.checkout.steps[k] }))}
      current={index}
      labels={{ nav: t.progress.label, done: t.progress.done, current: t.progress.current, stepOf: fill(t.checkout.stepOf, { n: index + 1, total: keys.length }) }}
    />
  );
}
