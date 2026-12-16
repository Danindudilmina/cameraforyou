import type { Metadata } from "next";
import { getMessages } from "@/i18n";
import { requireStaff } from "@/lib/auth";
import { PasswordForm } from "./PasswordForm";

export const instant = false;
export const metadata: Metadata = { title: "New password", robots: { index: false, follow: false } };

/** Signed in with the authenticator code: choose a new password. */
export default async function PasswordPage() {
  await requireStaff();
  const t = getMessages().admin.reset;
  return (
    <>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <PasswordForm />
    </>
  );
}
