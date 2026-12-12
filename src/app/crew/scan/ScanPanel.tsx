"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { scanEquipment } from "../actions";
import { QrScanner } from "@/components/QrScanner";

type Item = { tag: string; name: string };
export function ScanPanel({ jobs, code, mode: m0, onJob, shop }: { jobs: { code: string; label: string }[]; code: string | null; mode: "out" | "in"; onJob: Item[]; shop: Item[] }) {
  const [mode, setMode] = useState(m0);
  const [log, setLog] = useState<{ ok: boolean; message: string }[]>([]);
  const [pending, start] = useTransition();
  const router = useRouter();
  const scan = (raw: string) => start(async () => { const r = await scanEquipment(code, raw, mode); setLog((l) => [r, ...l].slice(0, 6)); router.refresh(); });
  return (
    <div className="grid gap-3">
      {jobs.length > 1 && (
        <label className="label">Job<select className="input" value={code ?? ""} onChange={(e) => router.push(`/crew/scan?job=${e.target.value}`)}>{jobs.map((j) => <option key={j.code} value={j.code}>{j.label}</option>)}</select></label>
      )}
      <div className="grid grid-cols-2 bg-white rounded-xl p-1 border border-line" role="tablist">
        {(["out", "in"] as const).map((k) => <button key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)} className={`min-h-11 rounded-lg font-semibold text-sm ${mode === k ? "bg-deep text-white" : ""}`}>{k === "out" ? "Load out to job" : "Return to shop"}</button>)}
      </div>
      <div className="card-w grid gap-3">
        <QrScanner onCode={scan} label="Scan next tag" placeholder="Tag, e.g. VAC-01" />
        {pending && <p className="text-sm" role="status">Saving…</p>}
        <ul className="grid gap-1 text-sm" aria-live="polite">{log.map((l, i) => <li key={i} className={l.ok ? "text-ok" : "text-bad"}>{l.ok ? "✓" : "✗"} {l.message}</li>)}</ul>
      </div>
      <section className="card-w text-sm">
        <h2 className="font-semibold mb-2">{mode === "out" ? "Suggested for this job (in the shop)" : "Bring back to the shop"}</h2>
        <ul className="grid gap-1">
          {(mode === "out" ? shop : onJob).map((e) => <li key={e.tag} className="flex justify-between items-center gap-2 min-h-11"><span><b className="font-mono">{e.tag}</b> {e.name}</span><button className="btn !min-h-9" onClick={() => scan(e.tag)} disabled={pending}>{mode === "out" ? "Load" : "Return"}</button></li>)}
          {(mode === "out" ? shop : onJob).length === 0 && <li className="text-mute">Nothing here.</li>}
        </ul>
        {mode === "out" && onJob.length > 0 && <p className="mt-2 text-mute">Already on this job: {onJob.map((e) => e.tag).join(", ")}</p>}
      </section>
    </div>
  );
}
