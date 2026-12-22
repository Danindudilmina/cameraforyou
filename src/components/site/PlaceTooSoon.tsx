import { CircleAlert } from "lucide-react";
import { whatsappLink } from "@/config/business";
import { getMessages } from "@/i18n";
import { WhatsAppIcon } from "@/components/layout/icons";
import { ChangePlaceButton } from "./ChangePlaceButton";

/** Shared stock: the chosen pickup is too soon to bring the gear there, with the ways forward. */
export function PlaceTooSoon({ text }: { text: string }) {
  const t = getMessages();
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-card border border-danger bg-surface p-4">
      <p className="flex items-start gap-2 font-semibold text-danger">
        <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
        {text}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <ChangePlaceButton label={t.site.placeNoticeChange} />
        <a href={whatsappLink()} className="flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">
          <WhatsAppIcon className="size-5" />
          {t.site.messageUs}
        </a>
      </div>
    </div>
  );
}
