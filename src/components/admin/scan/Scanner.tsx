"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Flashlight, FlashlightOff, Keyboard } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { LensSpinner } from "@/components/ui/LensSpinner";
import { useMessages } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { hadTap, useSoundUnlock } from "./feedback";

/*
 * The camera scanner (docs/addon-qr-whatsapp.md, Part A). Opens the back camera inside the
 * website and keeps scanning item after item. Chrome on Android has a built-in barcode reader;
 * Safari on iPhone does not, so a maintained reader (barcode-detector, zxing-wasm) is loaded
 * only on scanning screens, from this site. "Type code" always works, camera or not.
 */

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type CamState = "off" | "starting" | "on" | "denied" | "none" | "insecure";

async function makeDetector(): Promise<Detector> {
  const native = (globalThis as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
  if (native?.getSupportedFormats) {
    try {
      if ((await native.getSupportedFormats()).includes("qr_code")) return new native({ formats: ["qr_code"] });
    } catch {}
  }
  const lib = await import("barcode-detector/ponyfill");
  // Loaded and made ready now, not at the first picture.
  await lib.prepareZXingModule({
    fireImmediately: true,
    overrides: {
      locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? `/vendor/zxing_reader.wasm?v=${lib.ZXING_WASM_VERSION}` : prefix + path),
    },
  });
  return new lib.BarcodeDetector({ formats: ["qr_code"] }) as unknown as Detector;
}

export function Scanner({ onCode, autoStart = true, paused = false, goodKey = null }: { /** Return the check's promise: the scanner says "Checking" and reads nothing else until it is done. */ onCode: (raw: string, method: "camera" | "typed") => void | Promise<void>; autoStart?: boolean; paused?: boolean; /** Changes with every good scan: the typing box then closes, so the list below comes back into view. */ goodKey?: string | null }) {
  const m = useMessages().admin.scan;
  useSoundUnlock();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const detector = useRef<Promise<Detector> | null>(null);
  const checking = useRef(false);
  const [busy, setBusy] = useState(false);
  const last = useRef<{ raw: string; at: number }>({ raw: "", at: 0 });
  const pausedRef = useRef(paused);
  const onCodeRef = useRef(onCode);
  const [cam, setCam] = useState<CamState>("off");
  const [torch, setTorch] = useState<boolean | null>(null);
  const [typing, setTyping] = useState<boolean | null>(null);
  const noCamera = cam === "denied" || cam === "none" || cam === "insecure";
  const [lastGood, setLastGood] = useState(goodKey);
  if (goodKey && goodKey !== lastGood) {
    setLastGood(goodKey);
    // Without a camera every code is typed: the box then stays open for the next one.
    if (!noCamera) setTyping(false);
  }
  const [typed, setTyped] = useState("");

  useEffect(() => {
    pausedRef.current = paused;
    onCodeRef.current = onCode;
  });

  const loadDetector = useCallback(() => {
    detector.current ??= makeDetector().catch((e) => {
      // Try again at the next start (e.g. the connection dropped while loading).
      detector.current = null;
      throw e;
    });
    return detector.current;
  }, []);

  const check = useCallback(async (raw: string, method: "camera" | "typed") => {
    if (checking.current) return;
    const running = onCodeRef.current(raw, method);
    if (!running) return;
    checking.current = true;
    setBusy(true);
    try {
      await running;
    } finally {
      checking.current = false;
      last.current.at = Date.now();
      setBusy(false);
    }
  }, []);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setTorch(null);
    setCam("off");
  }, []);

  const start = useCallback(async () => {
    if (!window.isSecureContext) return setCam("insecure");
    if (!navigator.mediaDevices?.getUserMedia) return setCam("none");
    setCam("starting");
    // The reader loads while the camera opens.
    const ready = loadDetector();
    ready.catch(() => undefined);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      stream.current = s;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play().catch(() => undefined);
      }
      const track = s.getVideoTracks()[0];
      const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
      setTorch(caps.torch ? false : null);
      await ready;
      setCam("on");
    } catch (e) {
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      const name = (e as { name?: string }).name;
      setCam(name === "NotAllowedError" || name === "SecurityError" ? "denied" : name === "NotFoundError" || name === "OverconstrainedError" ? "none" : "denied");
    }
  }, [loadDetector]);

  // Have the reader ready before anyone taps Start camera.
  useEffect(() => {
    if (window.isSecureContext) loadDetector().catch(() => undefined);
  }, [loadDetector]);

  // Start when shown; stop when the page is hidden or left (the camera light goes off).
  useEffect(() => {
    // Opens by itself only after a tap on this page (e.g. the Scan button). Opened straight from a
    // link, the person taps "Start camera" first: that tap is what lets the phone beep and buzz.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- starting the camera is the effect
    if (autoStart && hadTap()) void start();
    const onHide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    };
  }, [autoStart, start, stop]);

  // Read about ten pictures a second while the camera is on.
  useEffect(() => {
    if (cam !== "on") return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (!alive) return;
      const v = video.current;
      if (v && detector.current && v.readyState >= 2 && !pausedRef.current && !checking.current) {
        try {
          const found = await (await detector.current).detect(v);
          const raw = found[0]?.rawValue?.trim();
          const now = Date.now();
          // The same label held in front of the camera counts once (until 2.5 s after it leaves).
          const fresh = raw && (raw !== last.current.raw || now - last.current.at > 2500);
          if (raw) last.current = { raw, at: now };
          if (fresh && alive) void check(raw, "camera");
        } catch {}
      }
      timer = setTimeout(tick, 80);
    };
    void tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [cam, check]);

  const toggleTorch = async () => {
    const track = stream.current?.getVideoTracks()[0];
    if (!track || torch === null) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] });
      setTorch(!torch);
    } catch {
      setTorch(null);
    }
  };

  const submitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typed.trim() || checking.current) return;
    void check(typed.trim(), "typed");
    setTyped("");
  };

  // Without a camera the box is open from the start.
  const showTyping = typing ?? noCamera;
  const isIphone = typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);

  return (
    <div className="flex flex-col gap-3">
      <div className={cn("relative overflow-hidden rounded-card bg-black", cam === "on" || cam === "starting" ? "aspect-[4/3]" : "hidden")}>
        {/* The camera picture, muted and inline so phones play it inside the page. */}
        <video ref={video} className="size-full object-cover" playsInline muted aria-label={m.pointAt} />
        {cam === "starting" && (
          <div className="absolute inset-0 flex items-center justify-center text-white">
            <LensSpinner size={40} label={m.starting} />
          </div>
        )}
        {cam === "on" && (
          <p className="absolute inset-x-0 bottom-0 bg-black/60 px-3 py-2 text-center text-sm font-medium text-white" role={busy ? "status" : undefined}>{busy ? m.checking : m.pointAt}</p>
        )}
      </div>

      {cam === "denied" && (
        <div role="alert" className="flex flex-col gap-2 rounded-card border border-danger/30 bg-danger-tint p-4 text-ink">
          <p className="font-semibold text-danger">{m.denied}</p>
          <p>{isIphone ? m.deniedIphone : m.deniedAndroid}</p>
        </div>
      )}
      {cam === "none" && <p className="rounded-card border border-line bg-off-white p-4">{m.noCamera}</p>}
      {cam === "insecure" && <p className="rounded-card border border-line bg-off-white p-4">{m.insecure}</p>}

      <div className="flex flex-wrap gap-2">
        {cam === "on" || cam === "starting" ? (
          <Button variant="secondary" onClick={stop}>
            <CameraOff aria-hidden className="size-5" />
            {m.stopCamera}
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => void start()}>
            <Camera aria-hidden className="size-5" />
            {m.startCamera}
          </Button>
        )}
        {torch !== null && (
          <Button variant="secondary" onClick={() => void toggleTorch()} aria-pressed={torch}>
            {torch ? <FlashlightOff aria-hidden className="size-5" /> : <Flashlight aria-hidden className="size-5" />}
            {torch ? m.torchOff : m.torchOn}
          </Button>
        )}
        <Button variant="secondary" onClick={() => setTyping(!showTyping)} aria-expanded={showTyping}>
          <Keyboard aria-hidden className="size-5" />
          {m.typeCode}
        </Button>
      </div>

      {showTyping && (
        <form onSubmit={submitTyped} className="flex flex-col gap-2">
          <TextField
            label={m.typeLabel}
            hint={m.typeHint}
            value={typed}
            onChange={(e) => setTyped(e.currentTarget.value)}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
          />
          <Button type="submit" variant="secondary" className="self-start" loading={busy} loadingLabel={m.checking}>
            {m.typeSubmit}
          </Button>
        </form>
      )}
    </div>
  );
}
