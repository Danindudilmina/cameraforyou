import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/** Back link for long admin pages. Stays just under the black header (56px) while the page scrolls. */
export function BackBar({ href, label }: { href: string; label: string }) {
  return (
    <div className="sticky top-[calc(56px+env(safe-area-inset-top))] z-20 -mx-4 -mt-4 border-b border-line bg-off-white px-4 py-1 sm:-mx-6 sm:px-6 md:-mt-6">
      <Link href={href} className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-card px-2 font-medium hover:bg-surface">
        <ArrowLeft aria-hidden className="size-5" />
        {label}
      </Link>
    </div>
  );
}
