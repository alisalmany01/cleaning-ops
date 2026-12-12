"use client";
import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toggleWalkthrough, signOff } from "@/app/crew/actions";

export function Walkthrough({ code, items, passed, total, pendingOv, notDone }: { code: string; items: { label: string; done: boolean }[]; passed: number; total: number; pendingOv: number; notDone: number }) {
  const [list, set] = useOptimistic(items, (s, { i, done }: { i: number; done: boolean }) => s.map((x, k) => (k === i ? { ...x, done } : x)));
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const ticked = list.filter((x) => x.done).length;
  const ready = ticked === list.length && pendingOv === 0 && notDone === 0;
  const label = ready ? "Sign off and send to client" : notDone ? `${notDone} sections not passed yet` : pendingOv ? "Waiting on override approval" : `${ticked} of ${list.length} checked`;
  return (
    <div className="card-w grid gap-4">
      <div className="flex justify-between text-sm"><span>Rooms passed</span><b>{passed} of {total}</b></div>
      {pendingOv > 0 && <p className="text-sm rounded-lg bg-amber-50 p-2">{pendingOv} override{pendingOv > 1 ? "s" : ""} waiting on the office (auto-approves after the fallback time).</p>}
      <fieldset className="grid gap-1"><legend className="font-semibold mb-1">Walk every room and check</legend>
        {list.map((x, i) => (
          <label key={x.label} className="flex items-center gap-3 min-h-11 text-sm">
            <input type="checkbox" className="size-5 accent-brand" checked={x.done} onChange={(e) => { const done = e.target.checked; start(async () => { set({ i, done }); await toggleWalkthrough(code, i, done); }); }} />{x.label}
          </label>
        ))}
      </fieldset>
      <p className="text-xs text-mute">Signing off sends the after photos to the client, then the invoice and a review request.</p>
      <button className="btn-ok text-base" disabled={!ready || pending} onClick={() => start(async () => { const r = await signOff(code); setMsg(r.message); router.refresh(); })}>{label}</button>
      {msg && <p className="text-sm font-semibold" role="status">{msg}</p>}
    </div>
  );
}
