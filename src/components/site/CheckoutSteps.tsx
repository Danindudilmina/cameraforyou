"use client";

import { ProgressLenses } from "@/components/booking/LensRing";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";

/** Booking > Details > (ID check) > Review. The ID step shows only for customers who need it. */
export function CheckoutSteps({ current, withId }: { current: "details" | "verify" | "review"; withId: boolean }) {
  const t = useMessages();
  const keys = withId ? (["cart", "details", "verify", "review"] as const) : (["cart", "details", "review"] as const);
  const index = (keys as readonly string[]).indexOf(current);
  return (
    <ProgressLenses
      steps={keys.map((k) => ({ key: k, label: t.checkout.steps[k] }))}
      current={index}
      labels={{ nav: t.progress.label, done: t.progress.done, current: t.progress.current, stepOf: fill(t.checkout.stepOf, { n: index + 1, total: keys.length }) }}
    />
  );
}
