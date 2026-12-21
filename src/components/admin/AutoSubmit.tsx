"use client";

import { Select } from "@/components/ui/Select";

/** A dropdown that applies its filter as soon as it changes. */
export function AutoSubmitSelect(props: Omit<React.ComponentProps<typeof Select>, "autoSubmit">) {
  return <Select {...props} autoSubmit />;
}
