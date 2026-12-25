"use client";

/** Stays on screen while the client scrolls: where they are, what is done, what comes next. */
export function RequestProgress({ steps, step, reached, onGo }: { steps: string[]; step: number; reached: number; onGo: (i: number) => void }) {
  const next = steps[step + 1];
  return (
    <nav aria-label="Request progress" className="sticky top-0 z-10 bg-white border-b border-line -mx-4 px-4 lg:mx-0 lg:px-0 pt-3 pb-1 sm:pb-3">
      <p className="grid sm:flex sm:items-baseline sm:justify-between sm:gap-x-4">
        <span className="font-bold" aria-live="polite"><span className="text-brand">Step {step + 1} of {steps.length}</span><span className="sm:hidden">: {steps[step]}</span></span>
        <span className="text-sm text-mute">{next ? `Next: ${next}` : "Last step: check and send"}</span>
      </p>
      <ol className="flex gap-1.5 sm:gap-0 sm:mt-2">
        {steps.map((name, i) => {
          const current = i === step;
          const done = i < reached && !current;
          const filled = done || current;
          return (
            <li key={name} className="relative flex-1">
              {i > 0 && <span aria-hidden className={`hidden sm:block absolute top-4 right-1/2 w-full h-1 -translate-y-1/2 ${i <= reached ? "bg-brand" : "bg-line"}`} />}
              <button type="button" disabled={i > reached} onClick={() => onGo(i)} aria-current={current ? "step" : undefined} aria-label={`Step ${i + 1}: ${name}${done ? ", done" : ""}`} className="relative z-1 w-full min-h-11 grid content-center sm:content-start justify-items-center gap-1 cursor-pointer disabled:cursor-default">
                <span aria-hidden className={`sm:hidden w-full rounded-full ${current ? "h-3" : "h-2"} ${filled ? "bg-brand" : "bg-line"}`} />
                <span aria-hidden className={`hidden sm:grid size-8 place-items-center rounded-full border-2 text-sm font-bold ${filled ? "bg-brand border-brand text-white" : "bg-white border-line text-mute"} ${current ? "ring-4 ring-brand/20" : ""}`}>{done ? "✓" : i + 1}</span>
                <span aria-hidden className={`hidden sm:block px-1 text-xs text-center ${current ? "font-bold text-brand" : done ? "font-medium" : "text-mute"}`}>{name}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
