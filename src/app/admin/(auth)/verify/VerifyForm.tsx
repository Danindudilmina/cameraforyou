"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { LensSpinner } from "@/components/ui/LensSpinner";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { createClient } from "@/lib/supabase/browser";

type Mode =
  | { kind: "loading" }
  | { kind: "enroll"; factorId: string; qr: string; secret: string; uri: string }
  | { kind: "challenge"; factorId: string }
  | { kind: "error"; message: string };

/**
 * First time: add the authenticator app (enrol). Every sign-in after that: type the 6-digit code.
 * On success the session is raised to two-step level (aal2) and the admin opens.
 */
/** After a password reset link the next stop is the new-password screen. */
const afterCode = () => (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("next") === "password" ? "/admin/password" : "/admin");

export function VerifyForm() {
  const t = useMessages().admin.verify;
  const router = useRouter();
  const [mode, setMode] = useState<Mode>({ kind: "loading" });
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const { data: claims } = await supabase.auth.getClaims();
      if (!claims?.claims?.sub) {
        router.replace("/admin/login");
        return;
      }
      if (claims.claims.aal === "aal2") {
        router.replace(afterCode());
        return;
      }
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) {
        if (!cancelled) setMode({ kind: "error", message: fill(t.failed, { reason: error.message }) });
        return;
      }
      const verified = data.totp.find((f) => f.status === "verified");
      if (verified) {
        if (!cancelled) setMode({ kind: "challenge", factorId: verified.id });
        return;
      }
      // Remove half-finished enrolments from earlier attempts, then start a new one.
      for (const f of data.all.filter((f) => f.factor_type === "totp" && f.status !== "verified")) {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const enrolled = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Camera For You admin", issuer: "Camera For You" });
      if (enrolled.error) {
        if (!cancelled) setMode({ kind: "error", message: fill(t.failed, { reason: enrolled.error.message }) });
        return;
      }
      if (!cancelled)
        setMode({
          kind: "enroll",
          factorId: enrolled.data.id,
          qr: enrolled.data.totp.qr_code,
          secret: enrolled.data.totp.secret,
          uri: enrolled.data.totp.uri,
        });
    })();
    return () => {
      cancelled = true;
    };
  }, [router, t.failed]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mode.kind !== "enroll" && mode.kind !== "challenge") return;
    if (!/^\d{6}$/.test(code)) {
      setError(t.wrongCode);
      return;
    }
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: mode.factorId, code });
    setBusy(false);
    if (error) {
      setError(t.wrongCode);
      setCode("");
      return;
    }
    router.replace(afterCode());
    router.refresh();
  }

  if (mode.kind === "loading") return <LensSpinner size={32} label="Loading" className="text-magenta" />;
  if (mode.kind === "error")
    return (
      <p role="alert" className="flex items-start gap-2 font-medium text-danger">
        <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
        {mode.message}
      </p>
    );

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      {mode.kind === "enroll" ? (
        <div className="flex flex-col gap-4">
          <p>{t.enrollIntro}</p>
          <p>{t.step1}</p>
          <div className="flex flex-col gap-2">
            <p>{t.step2Phone}</p>
            <a
              href={mode.uri}
              className="inline-flex min-h-12 items-center justify-center rounded-card border border-ink bg-surface px-4 font-semibold"
            >
              {t.openApp}
            </a>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted">{t.step2Scan}</p>
            {/* The QR code is an SVG image made by Supabase for this enrolment only. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mode.qr} alt="QR code for the authenticator app" className="size-44 rounded-card border border-line bg-white p-2" />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted">{t.orKey}</p>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 rounded-card border border-line bg-surface px-3 py-2 text-sm break-all">{mode.secret}</code>
              <Button
                variant="secondary"
                onClick={async () => {
                  await navigator.clipboard.writeText(mode.secret);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}
                {copied ? t.copied : t.copyKey}
              </Button>
            </div>
          </div>
          <p>{t.step3}</p>
        </div>
      ) : (
        <p>{t.challengeIntro}</p>
      )}
      <TextField
        label={t.code}
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={6}
        value={code}
        onChange={(e) => setCode(e.currentTarget.value.replace(/\D/g, "").slice(0, 6))}
        error={error}
        autoFocus={mode.kind === "challenge"}
      />
      <Button type="submit" size="lg" loading={busy} loadingLabel={t.submit}>
        {t.submit}
      </Button>
    </form>
  );
}
