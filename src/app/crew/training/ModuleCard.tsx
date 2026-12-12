"use client";
import { useState, useTransition } from "react";
import { completeModule } from "../actions";

export function ModuleCard({ id, title, summary, minutes, status, done, quiz }: { id: string; title: string; summary: string; minutes: number; status: React.ReactNode; done: boolean; quiz: { q: string; options: string[]; answer: number } | null }) {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(-1);
  const [pending, start] = useTransition();
  const correct = !quiz || pick === quiz.answer;
  return (
    <article className="card-w grid gap-2">
      <div className="flex justify-between gap-2 items-start"><h2 className="font-bold">{title}</h2>{status}</div>
      <p className="text-xs text-mute">{minutes} min</p>
      {!open ? <button className="btn" onClick={() => setOpen(true)}>{done ? "Review" : "Start"}</button> : (
        <div className="grid gap-3 text-sm">
          <p>{summary}</p>
          {quiz && (
            <fieldset className="grid gap-1"><legend className="font-semibold">Quick check: {quiz.q}</legend>
              {quiz.options.map((o, i) => <label key={o} className="flex gap-2 min-h-11 items-center"><input type="radio" name={`q-${id}`} className="size-5" checked={pick === i} onChange={() => setPick(i)} />{o}</label>)}
              {pick >= 0 && <p className={correct ? "text-ok font-semibold" : "text-bad font-semibold"}>{correct ? "Correct. Soften, lift, then neutral cleaner." : "Not quite. Acid, scour pads and metal blades can etch or scratch."}</p>}
            </fieldset>
          )}
          {!done && <button className="btn-pri" disabled={!correct || pending || (!!quiz && pick < 0)} onClick={() => start(() => completeModule(id))}>Mark complete</button>}
        </div>
      )}
    </article>
  );
}
