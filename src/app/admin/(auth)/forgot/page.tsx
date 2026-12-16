import type { Metadata } from "next";
import { getMessages } from "@/i18n";
import { ForgotForm } from "./ForgotForm";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false, follow: false } };

export default function ForgotPage() {
  const t = getMessages().admin.reset;
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="text-muted">{t.intro}</p>
      </div>
      <ForgotForm />
    </>
  );
}
