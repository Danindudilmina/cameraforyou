"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, EyeOff, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useMessages } from "@/i18n/client";
import { decideReview } from "@/app/admin/(app)/reviews/actions";

export function ReviewDecision({ id, status }: { id: string; status: "pending" | "approved" | "rejected" }) {
  const t = useMessages().admin.reviews;
  const router = useRouter();
  const [busy, start] = useTransition();
  const act = (to: "approved" | "rejected") =>
    start(async () => {
      await decideReview(id, to);
      router.refresh();
    });
  if (status === "approved") {
    return (
      <Button variant="secondary" loading={busy} onClick={() => act("rejected")} className="sm:w-auto">
        <EyeOff aria-hidden className="size-5" />
        {t.hide}
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Button variant="secondary" loading={busy} onClick={() => act("approved")} className="sm:w-auto">
        <Check aria-hidden className="size-5" />
        {status === "rejected" ? t.publishAfterAll : t.publish}
      </Button>
      {status === "pending" && (
        <Button variant="secondary" loading={busy} onClick={() => act("rejected")} className="sm:w-auto">
          <X aria-hidden className="size-5" />
          {t.dontPublish}
        </Button>
      )}
    </div>
  );
}
