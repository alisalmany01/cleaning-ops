"use client";
import { useState } from "react";
import { shrinkPhoto } from "@/lib/shrink";

/** A file input for normal forms that swaps in shrunk photos before the form is sent. */
export function PhotoInput({ onFiles, ...props }: Omit<React.ComponentProps<"input">, "type" | "onChange"> & { onFiles?: (f: File[]) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <input {...props} type="file" className="input" onChange={async (e) => {
        const el = e.currentTarget;
        setBusy(true);
        const dt = new DataTransfer();
        for (const f of Array.from(el.files ?? [])) dt.items.add(await shrinkPhoto(f));
        el.files = dt.files;
        setBusy(false);
        onFiles?.(Array.from(dt.files));
      }} />
      {busy && <span className="text-xs text-mute" role="status">Preparing photos…</span>}
    </>
  );
}
