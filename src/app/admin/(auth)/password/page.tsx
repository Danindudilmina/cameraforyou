import type { Metadata } from "next";
import { getMessages } from "@/i18n";
import { BackLink } from "@/components/layout/trail";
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
      {/* Close above the title, as on the other admin pages. */}
      <div className="-mt-6 -mb-4">
        <BackLink href="/admin/more" label={getMessages().admin.more.title} className="hover:bg-surface" />
      </div>
      <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
      <PasswordForm />
    </>
  );
}
