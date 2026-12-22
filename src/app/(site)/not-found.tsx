import Link from "next/link";
import { KeepBottomNav } from "@/components/layout/action-bar";
import { getMessages } from "@/i18n";

export default function NotFound() {
  const t = getMessages().errorPage;
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-12">
      <KeepBottomNav />
      <h1 className="text-3xl font-bold">{t.notFoundTitle}</h1>
      <p>{t.notFoundText}</p>
      <Link href="/gear" className="flex min-h-13 items-center justify-center rounded-card bg-magenta px-4 font-semibold text-white hover:bg-magenta-dark">
        {t.seeGear}
      </Link>
      <Link href="/" className="flex min-h-11 items-center font-medium underline underline-offset-4">
        {t.home}
      </Link>
    </div>
  );
}
