import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { CircleAlert } from "lucide-react";
import { getMessages } from "@/i18n";
import { Button } from "@/components/ui/Button";
import { openResetLink } from "../reset-actions";

export const instant = false;
export const metadata: Metadata = { title: "Set a new password", robots: { index: false, follow: false } };

export default async function ResetPage({ searchParams }: PageProps<"/admin/reset">) {
  await connection();
  const t = getMessages().admin.reset;
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t : "";
  if (sp.expired || !token)
    return (
      <>
        <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
        <p role="alert" className="flex items-start gap-2 font-medium text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          {t.expired}
        </p>
        <Link href="/admin/forgot" className="flex min-h-11 items-center self-start font-semibold underline underline-offset-4">
          {t.again}
        </Link>
      </>
    );
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold md:text-3xl">{t.continueTitle}</h1>
        <p className="text-muted">{t.continueIntro}</p>
      </div>
      <form action={openResetLink}>
        <input type="hidden" name="t" value={token} />
        <Button type="submit" size="lg" className="w-full">
          {t.continue}
        </Button>
      </form>
    </>
  );
}
