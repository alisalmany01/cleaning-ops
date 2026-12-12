"use client";
import { useEffect, useRef, useState } from "react";

type Detector = { detect: (s: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

/** Camera QR scanner using the browser's BarcodeDetector, with a typed fallback. */
export function QrScanner({ onCode, label = "Scan QR code", placeholder = "Or type the code" }: { onCode: (code: string) => void; label?: string; placeholder?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const supported = typeof window !== "undefined" && "BarcodeDetector" in window;

  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null;
    let stop = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const det: Detector = new (window as any).BarcodeDetector({ formats: ["qr_code"] });
        const tick = async () => {
          if (stop || !video.current) return;
          try {
            const found = await det.detect(video.current);
            if (found[0]) { onCode(found[0].rawValue); setOn(false); return; }
          } catch { /* keep trying */ }
          setTimeout(tick, 250);
        };
        tick();
      } catch {
        setErr("Camera not available. Type the code instead.");
        setOn(false);
      }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [on, onCode]);

  return (
    <div className="grid gap-2">
      {on && <video ref={video} className="w-full rounded-xl bg-black aspect-square object-cover" muted playsInline />}
      {supported && <button type="button" className="btn-pri" onClick={() => setOn((v) => !v)}>{on ? "Stop camera" : label}</button>}
      {err && <p className="text-sm text-bad">{err}</p>}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) { onCode(typed.trim()); setTyped(""); } }}>
        <label className="sr-only" htmlFor="qr-typed">{placeholder}</label>
        <input id="qr-typed" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={placeholder} autoCapitalize="characters" />
        <button className="btn">Enter</button>
      </form>
    </div>
  );
}
