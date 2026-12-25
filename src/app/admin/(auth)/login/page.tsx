import type { Metadata } from "next";
import { getMessages } from "@/i18n";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { StatusLabel } from "@/components/ui/StatusLabel";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  const t = getMessages().admin;
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold md:text-3xl">{t.login.title}</h1>
        <p className="text-muted">{t.login.intro}</p>
      </div>
      {isSupabaseConfigured() ? <LoginForm /> : <StatusLabel tone="danger">{t.notConnected}</StatusLabel>}
    </>
  );
}
