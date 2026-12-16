"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Share2 } from "lucide-react";
import { SavedIcon } from "@/components/layout/icons";
import { useMessages } from "@/i18n/client";
import { fill } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { setSaved, useSaved } from "./saved-store";

const iconBtn = "flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-card px-2 font-medium hover:bg-off-white";

/** "<- Back" on the left; save (bookmark) and share on the right. */
export function ProductTopBar({ productId, name, backHref, backLabel }: { productId: string; name: string; backHref: string; backLabel: string }) {
  const t = useMessages();
  const saved = useSaved().includes(productId);
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url = location.href.split("?")[0];
    if (navigator.share) {
      try {
        await navigator.share({ title: name, url });
      } catch {
        // closed the share sheet
      }
      return;
    }
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="flex items-center justify-between gap-2">
      <Link href={backHref} className={cn(iconBtn, "-ml-2")}>
        <ArrowLeft aria-hidden className="size-5" />
        <span>{backLabel}</span>
      </Link>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-pressed={saved}
          aria-label={fill(saved ? t.product.unsaveLabel : t.product.saveLabel, { name })}
          onClick={() => setSaved(productId, !saved)}
          className={cn(iconBtn, saved && "text-magenta-dark")}
        >
          <SavedIcon filled={saved} className="size-6" />
          <span className="text-sm">{saved ? t.product.saved : t.product.save}</span>
        </button>
        <button type="button" onClick={share} className={iconBtn} aria-label={t.product.share}>
          <Share2 aria-hidden className="size-5" />
          <span role="status" className="text-sm">
            {copied ? t.product.shareCopied : ""}
          </span>
        </button>
      </div>
    </div>
  );
}
