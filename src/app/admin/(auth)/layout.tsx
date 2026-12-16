import { Wordmark } from "@/components/brand/Logo";

/** Sign-in, setup and verification screens: simple, phone-first, one task per screen. */
export default function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="bg-black pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-md items-center px-4">
          <Wordmark on="dark" className="h-[18px] w-auto" />
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-8 pb-[max(32px,env(safe-area-inset-bottom))]">
        {children}
      </main>
    </>
  );
}
