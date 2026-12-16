"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Copy } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useMessages } from "@/i18n/client";
import { duplicateProduct, setArchived } from "@/app/admin/(app)/gear/actions";

export function ProductActions({ productId, archived }: { productId: string; archived: boolean }) {
  const t = useMessages().admin.gear;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await duplicateProduct(productId);
              if (r.ok && r.data) router.push(`/admin/gear/${r.data.id}`);
              else if (!r.ok) setError(r.error);
            })
          }
        >
          <Copy aria-hidden className="size-5" />
          {t.duplicate}
        </Button>
        <Button
          variant={archived ? "secondary" : "danger"}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await setArchived(productId, !archived);
              if (!r.ok) setError(r.error);
              router.refresh();
            })
          }
        >
          {archived ? <ArchiveRestore aria-hidden className="size-5" /> : <Archive aria-hidden className="size-5" />}
          {archived ? t.unarchive : t.archive}
        </Button>
      </div>
      {!archived && <p className="text-sm text-muted">{t.archiveHelp}</p>}
      {error && <p className="font-medium text-danger">{error}</p>}
    </div>
  );
}
