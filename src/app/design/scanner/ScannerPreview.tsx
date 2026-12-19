"use client";

import { useState } from "react";
import { Scanner } from "@/components/admin/scan/Scanner";
import { ScanResult, ScanSheet, WaitingNote, signal, type Shown } from "@/components/admin/scan/feedback";
import { parseScan } from "@/lib/labels/codes";
import { newId } from "@/lib/new-id";

export function ScannerPreview() {
  const [shown, setShown] = useState<Shown | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">Scan</h1>
      <Scanner
        autoStart={false}
        paused={Boolean(shown)}
        onCode={(raw) => {
          const t = parseScan(raw);
          const tone = t ? "good" : "bad";
          signal(tone);
          setShown({ key: newId(), tone, title: t ? `Sony A7 III · ${t.code}` : "Not one of our labels", detail: t ? undefined : "Try again, or type the code printed beside the QR." });
        }}
      />
      <WaitingNote n={2} />
      <ScanSheet shown={shown} onClose={() => setShown(null)} autoClose />
      <ScanResult shown={{ key: "w", tone: "warn", title: "U-0002 is the same model as U-0001 and is free for this booking." }} />
      <ScanResult shown={{ key: "b", tone: "bad", title: "This is a Canon EOS R6. The booking needs: Sony A7 III, Sigma 35mm f/1.4." }} />
    </div>
  );
}
