"use client";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitSectionPhoto, leadOverride, type PhotoResult } from "@/app/crew/actions";
import { shrinkPhoto } from "@/lib/shrink";
import { DemoNote } from "@/components/ui";

type Finding = { issue: string; where?: string; fix: string };

export function SectionCheck(p: { sectionId: string; sectionName: string; status: string; isLead: boolean; demo: boolean; lastFindings: Finding[]; overrideNote: string | null; nextHref: string; nextLabel: string }) {
  const file = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [res, setRes] = useState<PhotoResult | null>(null);
  const [ovOpen, setOvOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [ovMsg, setOvMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const status = res?.ok ? (res.result === "pass" ? "pass" : res.result === "retake" ? p.status : "reclean") : p.status;
  const findings: Finding[] = res?.ok ? res.findings : p.lastFindings;
  const done = status === "pass" || status === "override_approved";
  const canOverride = p.isLead && ["reclean", "override_rejected"].includes(status) && !ovMsg;

  const send = (f: File) => {
    setPreview(URL.createObjectURL(f));
    setRes(null);
    const fd = new FormData();
    fd.set("sectionId", p.sectionId);
    start(async () => { fd.set("photo", await shrinkPhoto(f)); setRes(await submitSectionPhoto(fd)); router.refresh(); });
  };

  return (
    <div className="grid gap-3">
      {p.demo && <DemoNote>AI is in demo mode: wet areas fail the first photo and pass the retake, so you can try the flow.</DemoNote>}
      <div className="card-w !p-3 grid gap-3">
        <p className="text-sm"><b>Now: {p.sectionName}.</b> Stand back about 1.5 m, whole section in frame, lights on.</p>
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Your photo" className="w-full rounded-xl aspect-[4/3] object-cover bg-panel" />
        )}
        {pending && <p className="text-sm font-semibold" role="status">Checking photo…</p>}
        {res && !res.ok && <p className="text-sm text-bad" role="alert">{res.error}</p>}
        {res?.ok && res.result === "retake" && <p className="text-sm text-warn font-semibold" role="alert">Retake: {res.summary}</p>}

        {status === "pass" && (
          <div className="rounded-xl bg-green-50 border border-green-200 p-3">
            <p className="font-bold text-ok text-lg">Pass</p>
            <p className="text-sm">Saved as the after photo for {p.sectionName}.{res?.ok && res.tries > 1 ? ` Took ${res.tries} tries; the office sees this to spot training needs.` : ""}</p>
          </div>
        )}
        {status === "override_approved" && <div className="rounded-xl bg-green-50 border border-green-200 p-3 text-sm"><b className="text-ok">Override approved.</b> {p.overrideNote}</div>}
        {status === "override_pending" && <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm"><b>Waiting on the office.</b> Keep working on other sections.</div>}

        {(status === "reclean" || status === "override_rejected") && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 grid gap-2">
            <p className="font-bold text-bad text-lg">Cleaning still required</p>
            {status === "override_rejected" && <p className="text-sm"><b>Office:</b> {p.overrideNote ?? "Please re-clean."}</p>}
            <ol className="list-decimal pl-5 text-sm grid gap-1">{findings.map((f, i) => <li key={i}><b>{f.issue}</b>{f.where ? `, ${f.where}` : ""}. {f.fix}</li>)}</ol>
            <Link href="/crew/stain" className="text-sm text-brand underline">Not sure about the surface? Open stain help</Link>
          </div>
        )}

        <input ref={file} type="file" accept="image/*" capture="environment" className="sr-only" aria-label={`Photo of ${p.sectionName}`} onChange={(e) => { const f = e.target.files?.[0]; if (f) send(f); e.target.value = ""; }} />
        {!done && status !== "override_pending" && (
          <button className="btn-hv text-base" disabled={pending} onClick={() => file.current?.click()}>
            {status === "todo" ? `Take photo of ${p.sectionName.toLowerCase()}` : "Re-cleaned, retake photo"}
          </button>
        )}
        {canOverride && !ovOpen && <button className="btn" onClick={() => setOvOpen(true)}>Lead override</button>}
        {ovOpen && !ovMsg && (
          <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await leadOverride(p.sectionId, reason); setOvMsg(r.message); if (r.ok) { setOvOpen(false); router.refresh(); } }); }}>
            <label className="label">Why is this done? The office sees your note with the photo.
              <textarea className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Etching in the glass from the trades, not dirt. Tried twice." required minLength={10} />
            </label>
            <div className="flex gap-2"><button className="btn-pri flex-1" disabled={pending}>Send override</button><button type="button" className="btn" onClick={() => setOvOpen(false)}>Cancel</button></div>
          </form>
        )}
        {ovMsg && <p className="text-sm font-semibold" role="status">{ovMsg}</p>}
        {(done || status === "override_pending") && <Link href={p.nextHref} className="btn-pri">{p.nextLabel}</Link>}
      </div>
    </div>
  );
}
