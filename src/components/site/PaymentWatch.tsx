"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Back from PayHere: refresh every 5 seconds (for 3 minutes) until the server notification has arrived. */
export function PaymentWatch({ text }: { text: string }) {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      if (++n > 36) return clearInterval(id);
      router.refresh();
    }, 5000);
    return () => clearInterval(id);
  }, [router]);
  return (
    <p role="status" className="rounded-card border border-info/40 bg-info-tint p-4 font-medium text-info">
      {text}
    </p>
  );
}
