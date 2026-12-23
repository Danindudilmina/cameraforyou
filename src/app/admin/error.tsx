"use client";

import { ErrorScreen } from "@/components/site/ErrorScreen";

/** Also covers the admin's own frame (sign-in check), so no answer from the database shows "Try again", not the sign-in page. */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} homeHref="/admin" />;
}
