"use client";
import { useRef, useState, useTransition } from "react";
import { askStainHelp } from "../actions";
import { shrinkPhoto } from "@/lib/shrink";
import { DemoNote } from "@/components/ui";

type R = Awaited<ReturnType<typeof askStainHelp>>;
export function StainHelper({ demo }: { demo: boolean }) {
  const file = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [res, setRes] = useState<R | null>(null);
  const [pending, start] = useTransition();
  const go = (f: File) => {
    setImg(URL.createObjectURL(f)); setRes(null);
    const fd = new FormData(); fd.set("note", note);
    start(async () => { fd.set("photo", await shrinkPhoto(f)); setRes(await askStainHelp(fd)); });
  };
  return (
    <div className="card-w grid gap-3">
      {demo && <DemoNote>Demo mode: shows a sample answer. Live answers need the AI key.</DemoNote>}
      <label className="label">Anything we should know? (optional)<input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. white crust on the island edge" /></label>
      <input ref={file} type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Close-up photo" onChange={(e) => { const f = e.target.files?.[0]; if (f) go(f); e.target.value = ""; }} />
      <button className="btn-hv text-base" onClick={() => file.current?.click()} disabled={pending}>{pending ? "Looking…" : "Take a close-up photo"}</button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {img && <img src={img} alt="Your close-up" className="rounded-xl w-full aspect-[4/3] object-cover" />}
      {res && !res.ok && <p className="text-bad text-sm" role="alert">{res.error}</p>}
      {res?.ok && (
        <div className="grid gap-2 text-sm" aria-live="polite">
          <p><b>Surface:</b> {res.surface} <span className="text-mute">({res.surfaceConfidence} confidence)</span></p>
          <p><b>Mess:</b> {res.stain}</p>
          {res.askLead && <p className="rounded-lg bg-amber-50 p-2 font-semibold">Not sure about this surface. Check with your lead before cleaning.</p>}
          <div><b>How</b><ol className="list-decimal pl-5">{res.steps.map((s) => <li key={s}>{s}</li>)}</ol></div>
          <p><b>Use:</b> {res.products.join(", ")}</p>
          <p className="text-bad"><b>Don&rsquo;t use:</b> {res.avoid.join(", ")}</p>
        </div>
      )}
    </div>
  );
}
