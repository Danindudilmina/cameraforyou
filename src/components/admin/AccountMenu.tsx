import { CircleUserRound, LogOut } from "lucide-react";
import { signOut } from "@/app/admin/(auth)/actions";
import { getMessages } from "@/i18n";

/**
 * Profile icon in the admin header: who is signed in, and Sign out.
 * Uses the browser's own popover, so a tap outside or Escape closes it. It is not a Sheet on purpose:
 * a Sheet adds a history step, and signing out from inside one could step back into the admin.
 */
export function AccountMenu({ name, role }: { name: string; role: string }) {
  const t = getMessages().admin;
  return (
    <>
      <button type="button" popoverTarget="cfy-account" aria-label={t.account} className="ml-auto flex size-11 items-center justify-center rounded-full hover:bg-white/10">
        <CircleUserRound aria-hidden className="size-7" />
      </button>
      {/* No display class here: it would show the closed menu. */}
      <div
        id="cfy-account"
        popover="auto"
        className="fixed inset-auto top-[calc(60px+env(safe-area-inset-top))] right-[max(8px,calc((100vw-1200px)/2+12px))] m-0 w-72 max-w-[calc(100vw-16px)] rounded-card border border-line bg-surface p-0 text-ink"
      >
        <div className="flex flex-col gap-0.5 border-b border-line p-4">
          <span className="font-semibold break-words">{name}</span>
          <span className="text-sm text-muted">{role}</span>
        </div>
        <form action={signOut}>
          <button type="submit" className="flex min-h-13 w-full items-center gap-3 px-4 font-semibold hover:bg-off-white">
            <LogOut aria-hidden className="size-5 text-muted" />
            {t.signOut}
          </button>
        </form>
      </div>
    </>
  );
}
