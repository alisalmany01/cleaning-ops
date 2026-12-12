"use client";
import { useState, useTransition } from "react";
import { checkIn, type CheckInResult } from "./actions";
import { QrScanner } from "@/components/QrScanner";

export function CheckInCard({ code, checkedIn, radius }: { code: string; checkedIn: string | null; radius: number }) {
  const [res, setRes] = useState<CheckInResult | null>(null);
  const [qr, setQr] = useState(false);
  const [pending, start] = useTransition();
  if (checkedIn || res?.ok) return <div className="rounded-xl bg-green-50 border border-green-200 p-3 text-sm text-ok font-semibold">✓ {res?.message ?? checkedIn}</div>;

  const gps = () => {
    if (!navigator.geolocation) return setRes({ ok: false, message: "This phone can't share location. Use the QR sign." });
    start(() => new Promise<void>((done) => {
      navigator.geolocation.getCurrentPosition(
        async (p) => { setRes(await checkIn(code, { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy })); done(); },
        () => { setRes({ ok: false, message: "Location blocked or unavailable. Scan the QR sign at the door." }); setQr(true); done(); },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
      );
    }));
  };
  return (
    <div className="grid gap-2">
      <button className="btn-hv text-base" onClick={gps} disabled={pending}>{pending ? "Getting your location…" : "Check in at site"}</button>
      <p className="text-xs text-mute">Counts when you&rsquo;re within {radius} m of the site. Weak GPS inside? <button className="underline" onClick={() => setQr(true)}>Scan the site&rsquo;s QR sign</button>.</p>
      {res && !res.ok && <p className="text-sm text-bad" role="alert">{res.message}</p>}
      {qr && <QrScanner label="Scan door sign" placeholder="Code under the QR" onCode={(c) => start(async () => setRes(await checkIn(code, null, c)))} />}
    </div>
  );
}
