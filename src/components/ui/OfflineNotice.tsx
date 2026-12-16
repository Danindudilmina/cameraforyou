"use client";

import { useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";
import { useMessages } from "@/i18n/client";

function subscribe(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

/** Keeps the page visible and says clearly when the connection drops. */
export function OfflineNotice({ onRetry, forceShow }: { onRetry?: () => void; forceShow?: boolean }) {
  const t = useMessages();
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  if (online && !forceShow) return null;
  return (
    <div role="status" className="flex items-center gap-3 rounded-card border border-white/15 bg-black px-3 py-2 text-white">
      <WifiOff aria-hidden className="size-5 shrink-0" />
      <p className="flex-1 text-sm">{t.common.offline}</p>
      <button
        type="button"
        onClick={onRetry ?? (() => window.location.reload())}
        className="min-h-11 rounded-card px-3 font-semibold text-white underline underline-offset-4"
      >
        {t.common.retry}
      </button>
    </div>
  );
}
