"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Back link for long admin pages. At the top of the page it is a plain link close above the title;
 * once it sticks under the black header (56px) a line separates it from what scrolls beneath.
 */
export function BackBar({ href, label }: { href: string; label: string }) {
  const bar = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const check = () => {
      const el = bar.current;
      if (el) setStuck(window.scrollY > 4 && el.getBoundingClientRect().top <= parseFloat(getComputedStyle(el).top) + 1);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, []);
  return (
    <div
      ref={bar}
      className={cn(
        "sticky top-[calc(56px+env(safe-area-inset-top))] z-20 -mx-4 -mt-4 -mb-3 border-b bg-off-white px-4 py-1 sm:-mx-6 sm:px-6",
        stuck ? "border-line" : "border-transparent",
      )}
    >
      <Link href={href} className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-card px-2 font-medium hover:bg-surface">
        <ArrowLeft aria-hidden className="size-5" />
        {label}
      </Link>
    </div>
  );
}
