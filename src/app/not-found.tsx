import Link from "next/link";
import { getMessages } from "@/i18n";
import { Wordmark } from "@/components/brand/Logo";

// Addresses that match no page at all (outside the shop's own layout).
export default function NotFound() {
  const t = getMessages().errorPage;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-black px-4 py-4">
        <Link href="/" aria-label="Camera For You home" className="inline-flex min-h-11 items-center">
          <Wordmark on="dark" title="Camera For You" className="h-5 w-auto" />
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-12">
        <h1 className="text-3xl font-bold">{t.notFoundTitle}</h1>
        <p>{t.notFoundText}</p>
        <Link href="/gear" className="flex min-h-13 items-center justify-center rounded-card bg-magenta px-4 font-semibold text-white hover:bg-magenta-dark">
          {t.seeGear}
        </Link>
        <Link href="/" className="flex min-h-11 items-center font-medium underline underline-offset-4">
          {t.home}
        </Link>
      </main>
    </div>
  );
}
