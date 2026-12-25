import { Plus } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { getMessages } from "@/i18n";

/** Today and Bookings: the page title with "New booking" beside it, for when the phone rings. */
export function TitleRow({ title }: { title: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h1 className="text-2xl font-bold md:text-3xl">{title}</h1>
      <ButtonLink href="/admin/bookings/new" className="shrink-0">
        <Plus aria-hidden className="size-5" />
        {getMessages().admin.newBooking.button}
      </ButtonLink>
    </div>
  );
}
