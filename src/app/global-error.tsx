"use client";

import { useEffect } from "react";

// Last resort when even the main layout fails: plain HTML, no app styles available.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    const e = error as { message?: string; digest?: string } | null;
    fetch("/api/errors", { method: "POST", keepalive: true, body: JSON.stringify({ message: e?.message ?? String(error), digest: e?.digest, path: location.pathname }) }).catch(() => {});
  }, [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 24, maxWidth: 480, margin: "0 auto", color: "#141414" }}>
        <h1 style={{ fontSize: 24 }}>Something went wrong</h1>
        <p>This page didn&apos;t load. Your booking and payments are safe. Try again, or message us on WhatsApp: 076 700 3456.</p>
        <button onClick={() => retry()} style={{ minHeight: 52, width: "100%", borderRadius: 8, border: 0, background: "#BF3C7E", color: "#fff", fontSize: 16, fontWeight: 600 }}>
          Try again
        </button>
      </body>
    </html>
  );
}
