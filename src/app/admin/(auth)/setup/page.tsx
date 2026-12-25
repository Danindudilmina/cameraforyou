import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { getMessages } from "@/i18n";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { ownerExists } from "@/lib/owner";
import { ButtonLink } from "@/components/ui/Button";
import { LensSpinner } from "@/components/ui/LensSpinner";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { SetupForm } from "./SetupForm";

export const metadata: Metadata = { title: "Create the owner account" };

async function SetupGate() {
  await connection();
  const t = getMessages().admin;
  if (!isSupabaseConfigured()) return <StatusLabel tone="danger">{t.notConnected}</StatusLabel>;
  if (await ownerExists()) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p>{t.setup.done}</p>
        <ButtonLink href="/admin/login">{t.setup.goToLogin}</ButtonLink>
      </div>
    );
  }
  return <SetupForm />;
}

export default function SetupPage() {
  const t = getMessages().admin;
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold md:text-3xl">{t.setup.title}</h1>
        <p className="text-muted">{t.setup.intro}</p>
      </div>
      <Suspense fallback={<LensSpinner size={32} label="Loading" className="text-magenta" />}>
        <SetupGate />
      </Suspense>
    </>
  );
}
