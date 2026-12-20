import { Suspense } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { Wordmark } from "@/components/brand/Logo";
import { LensSpinner } from "@/components/ui/LensSpinner";
import { requireStaff } from "@/lib/auth";
import { getMessages } from "@/i18n";
import { fill } from "@/i18n/fill";
import { signOut } from "../(auth)/actions";
import { AdminNav } from "@/components/admin/AdminNav";
import { WaPhoneSheet } from "@/components/admin/WaPhoneSheet";

/** Checks the session on the server before anything in the admin is shown. */
async function AdminShell({ children }: { children: React.ReactNode }) {
  const session = await requireStaff();
  const t = getMessages().admin;
  return (
    <>
      <header className="sticky top-0 z-30 bg-black pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex h-14 max-w-content items-center gap-3 pr-1 pl-4 sm:pr-3 sm:pl-6">
          <Link href="/admin" className="flex h-11 items-center gap-2" aria-label={t.title}>
            <Wordmark on="dark" title="" className="h-[18px] w-auto" />
            <span className="rounded bg-white/15 px-1.5 py-0.5 text-xs font-semibold tracking-wide">{t.title.toUpperCase()}</span>
          </Link>
          <form action={signOut} className="ml-auto">
            <button type="submit" className="flex min-h-11 items-center gap-2 rounded-card px-3 font-medium hover:bg-white/10">
              <LogOut aria-hidden className="size-5" />
              {t.signOut}
            </button>
          </form>
        </div>
      </header>
      <div className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-content flex-wrap items-center justify-between gap-x-4 px-2 sm:px-4">
          <AdminNav role={session.role} />
          <p className="px-2 pb-2 text-sm text-muted sm:pb-0">{fill(t.signedInAs, { name: session.fullName ?? session.email, role: t.roles[session.role] })}</p>
        </div>
      </div>
      <main id="main" className="mx-auto w-full max-w-content px-4 py-6 pb-[calc(96px+env(safe-area-inset-bottom))] sm:px-6 md:pb-[max(32px,env(safe-area-inset-bottom))]">
        {children}
      </main>
      <WaPhoneSheet />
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
