"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CircleAlert, CircleCheck, CloudOff, TriangleAlert } from "lucide-react";
import { useMessages } from "@/i18n/client";
import { plural } from "@/i18n/fill";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import type { ScanReply, Tone } from "@/lib/scan/service";

/*
 * What a scan feels like: a good scan gives a short buzz, a high beep and a green tick with the
 * item's name; a bad one a double buzz, a low double beep and a red message saying why.
 * Scans made without a connection wait on this phone ("Waiting to confirm") and are sent again.
 */

let audio: AudioContext | null = null;

function beep(freq: number, at: number, ms: number) {
  // After any earlier tap on this site, phones let sound start here too.
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    return;
  }
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.frequency.value = freq;
  o.type = "sine";
  g.gain.setValueAtTime(0.0001, audio.currentTime + at);
  g.gain.exponentialRampToValueAtTime(0.3, audio.currentTime + at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + at + ms / 1000);
  o.connect(g).connect(audio.destination);
  o.start(audio.currentTime + at);
  o.stop(audio.currentTime + at + ms / 1000 + 0.02);
}

/**
 * Phones only allow sound after a finished tap (finger lifted), not on touch-down.
 * iPhone: "playback" lets the beep play even with the silent switch on; a silent sound inside
 * the tap completes the unlock.
 */
export function unlockSound() {
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = "playback";
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    const src = audio.createBufferSource();
    src.buffer = audio.createBuffer(1, 1, 22050);
    src.connect(audio.destination);
    src.start(0);
  } catch {}
}

const TAP_EVENTS = ["pointerup", "touchend", "click", "keydown"] as const;

/** Unlocks sound on every tap anywhere on the page while a scanner is shown. */
export function useSoundUnlock() {
  useEffect(() => {
    const on = () => unlockSound();
    for (const e of TAP_EVENTS) document.addEventListener(e, on, { capture: true, passive: true });
    return () => {
      for (const e of TAP_EVENTS) document.removeEventListener(e, on, { capture: true });
    };
  }, []);
}

/** True once this page has had a tap, so sound and vibration are allowed. */
export function hadTap(): boolean {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return ua ? ua.hasBeenActive : true;
}

export function signal(tone: Tone | "waiting", sound = true) {
  const pattern = tone === "good" ? 60 : tone === "bad" ? [90, 70, 90] : [40, 60, 40];
  try {
    navigator.vibrate?.(pattern);
  } catch {}
  if (!sound) return;
  if (tone === "good") beep(1320, 0, 110);
  else if (tone === "bad") {
    beep(220, 0, 160);
    beep(220, 0.22, 160);
  } else {
    beep(660, 0, 80);
    beep(660, 0.14, 80);
  }
}

const look: Record<Tone | "waiting", { cls: string; Icon: typeof CircleCheck }> = {
  good: { cls: "border-success bg-[#EAF4EE] text-success", Icon: CircleCheck },
  bad: { cls: "border-danger bg-[#FBEDEC] text-danger", Icon: CircleAlert },
  warn: { cls: "border-info bg-[#EAF0F8] text-info", Icon: TriangleAlert },
  waiting: { cls: "border-line bg-off-white text-ink", Icon: CloudOff },
};

export type Shown = { tone: Tone | "waiting"; title: string; detail?: string; key: string };

/**
 * The result of a scan opens at once as a bottom sheet over the camera, so nobody has to scroll
 * to find it. The camera waits while it is open. A good scan closes by itself after 2.5 seconds
 * when `autoClose` (counting items at pickup, return, prepare and stock check); problems stay
 * until "Scan next" is tapped. The phone's back button closes it too.
 */
export function ScanSheet({ shown, onClose, autoClose = false, children }: { shown: Shown | null; onClose: () => void; autoClose?: boolean; children?: React.ReactNode }) {
  const m = useMessages().admin.scan;
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  const key = shown?.key;
  const good = shown?.tone === "good";
  useEffect(() => {
    if (!key || !good || !autoClose) return;
    const id = window.setTimeout(() => closeRef.current(), 2500);
    return () => window.clearTimeout(id);
  }, [key, good, autoClose]);
  return (
    <Sheet
      open={Boolean(shown)}
      onClose={onClose}
      title={m.resultTitle}
      footer={
        <Button size="lg" className="w-full" onClick={onClose}>
          {m.scanNext}
        </Button>
      }
    >
      <ScanResult shown={shown}>{children}</ScanResult>
    </Sheet>
  );
}

/** The result of the latest scan, announced to screen readers. */
export function ScanResult({ shown, children }: { shown: Shown | null; children?: React.ReactNode }) {
  if (!shown) return null;
  const { cls, Icon } = look[shown.tone];
  return (
    <div key={shown.key} role="status" aria-live="assertive" className={cn("flex flex-col gap-2 rounded-card border-2 p-4", cls)}>
      <p className="flex items-start gap-3 text-lg font-semibold">
        <Icon aria-hidden className="mt-0.5 size-7 shrink-0" />
        <span>{shown.title}</span>
      </p>
      {shown.detail && <p className="text-ink">{shown.detail}</p>}
      {children}
    </div>
  );
}

export type Pending = { clientId: string; raw: string; method: "camera" | "typed"; scannedAt: string };

/**
 * Sends each scan to the server. Without a connection it keeps the scan on this phone and sends
 * it again when the connection is back. `pending` is how many are waiting to confirm.
 */
export function useScanQueue(storageKey: string, send: (p: Pending) => Promise<ScanReply>, onReply: (r: ScanReply, p: Pending) => void) {
  const [pending, setPending] = useState<Pending[]>([]);
  const sendRef = useRef(send);
  const replyRef = useRef(onReply);
  const flushing = useRef(false);
  useEffect(() => {
    sendRef.current = send;
    replyRef.current = onReply;
  });

  const persist = useCallback(
    (list: Pending[]) => {
      try {
        if (list.length) localStorage.setItem(storageKey, JSON.stringify(list));
        else localStorage.removeItem(storageKey);
      } catch {}
    },
    [storageKey],
  );

  const flush = useCallback(async () => {
    if (flushing.current || !navigator.onLine) return;
    flushing.current = true;
    try {
      let list: Pending[] = [];
      try {
        list = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      } catch {}
      while (list.length) {
        const p = list[0];
        let r: ScanReply;
        try {
          r = await sendRef.current(p);
        } catch {
          break;
        }
        list = list.slice(1);
        persist(list);
        setPending(list);
        replyRef.current(r, p);
      }
      setPending(list);
    } finally {
      flushing.current = false;
    }
  }, [storageKey, persist]);

  useEffect(() => {
    void flush();
    const on = () => void flush();
    window.addEventListener("online", on);
    const timer = setInterval(on, 15_000);
    return () => {
      window.removeEventListener("online", on);
      clearInterval(timer);
    };
  }, [flush]);

  /** Returns the server's reply, or null when the scan is waiting to confirm. */
  const submit = useCallback(
    async (raw: string, method: "camera" | "typed"): Promise<ScanReply | null> => {
      const p: Pending = { clientId: crypto.randomUUID(), raw, method, scannedAt: new Date().toISOString() };
      const queue = () => {
        let list: Pending[] = [];
        try {
          list = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
        } catch {}
        list = [...list, p];
        persist(list);
        setPending(list);
        return null;
      };
      if (!navigator.onLine) return queue();
      try {
        return await sendRef.current(p);
      } catch {
        return queue();
      }
    },
    [storageKey, persist],
  );

  return { submit, pending: pending.length, flush };
}

export function WaitingNote({ n }: { n: number }) {
  const m = useMessages().admin.scan;
  if (!n) return null;
  return (
    <p role="status" className="flex items-start gap-2 rounded-card border border-line bg-off-white p-3">
      <CloudOff aria-hidden className="mt-0.5 size-5 shrink-0" />
      <span>
        <span className="font-semibold">{plural(m.waitingN, n)}</span>
        <br />
        {m.waitingHelp}
      </span>
    </p>
  );
}
