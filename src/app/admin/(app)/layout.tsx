import { Suspense } from "react";
import Link from "next/link";
import { Wordmark } from "@/components/brand/Logo";
import { LensSpinner } from "@/components/ui/LensSpinner";
import { requireStaff } from "@/lib/auth";
import { getMessages } from "@/i18n";
import { getFeatures } from "@/lib/features";
import { AccountMenu } from "@/components/admin/AccountMenu";
import { AdminNav } from "@/components/admin/AdminNav";
import { NoticeBell } from "@/components/admin/NoticeBell";
import { TrailRecorder } from "@/components/layout/trail";
import { ThemeButton } from "@/components/ui/ThemeButton";
import { WaPhoneSheet } from "@/components/admin/WaPhoneSheet";

/** Checks the session on the server before anything in the admin is shown. */
async function AdminShell({ children }: { children: React.ReactNode }) {
  const session = await requireStaff();
  const t = getMessages().admin;
  const features = await getFeatures();
  return (
    <>
      <header className="sticky top-0 z-30 bg-black pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex h-14 max-w-content items-center gap-2 pr-1 pl-4 sm:gap-3 sm:pr-3 sm:pl-6">
          <Link href="/admin" className="flex h-11 items-center gap-2" aria-label={t.title}>
            <Wordmark on="dark" title="" className="h-4 w-auto min-[400px]:h-[18px]" />
            <span className="rounded bg-white/15 px-1.5 py-0.5 text-[length:min(0.75rem,14px)] leading-4 font-semibold tracking-wide">{t.title.toUpperCase()}</span>
          </Link>
          <div className="ml-auto flex items-center sm:gap-1">
            {session.role !== "partner" && <NoticeBell />}
            <ThemeButton />
            <AccountMenu name={session.fullName ?? session.email ?? ""} role={t.roles[session.role]} />
          </div>
        </div>
      </header>
      {/* Tabs on wider screens; on phones the menu is the bar at the bottom, so nothing shows here. */}
      <div className="bg-surface md:border-b md:border-line">
        <div className="mx-auto max-w-content px-2 sm:px-4">
          <AdminNav role={session.role} reports={features.reports} />
        </div>
      </div>
      <main id="main" className="mx-auto w-full max-w-content px-4 pt-4 md:pt-6 pb-[calc(96px+var(--safe-bottom))] sm:px-6 md:pb-[max(32px,var(--safe-bottom))]">
        {children}
      </main>
      <WaPhoneSheet />
      <TrailRecorder />
    </>
  );
}

export default function AdminAppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center">
          <LensSpinner size={40} label="Loading" className="text-magenta" />
        </div>
      }
    >
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
