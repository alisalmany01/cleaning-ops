import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { time, dateTime } from "@/lib/format";
import { photoUrl } from "@/lib/storage";
import { Badge, Empty } from "@/components/ui";
import { decideOverride, approveOverride, rejectOverride } from "../actions";
import { parse } from "@/lib/json";

export const dynamic = "force-dynamic";

export default async function Approvals() {
  await requireUser(["office"]);
  const [pending, recent, settings, requests] = await Promise.all([
    db.override.findMany({ where: { status: "pending" }, orderBy: { createdAt: "asc" }, include: { lead: true, section: { include: { photos: { orderBy: { takenAt: "desc" } }, room: { include: { job: { include: { site: true } } } } } } } }),
    db.override.findMany({ where: { status: { not: "pending" } }, orderBy: { decidedAt: "desc" }, take: 15, include: { lead: true, decidedBy: true, section: { include: { room: { include: { job: true } } } } } }),
    db.settings.findUniqueOrThrow({ where: { id: 1 } }),
    db.job.findMany({ where: { status: "requested" }, include: { site: true, client: true } }),
  ]);
  return (
    <div className="grid gap-6">
      <header>
        <h1 className="h1">Approvals</h1>
        <p className="text-mute">Lead overrides of &ldquo;Cleaning still required&rdquo;. {settings.overrideMode === "office_approval" ? `Every override needs office approval; unanswered ones auto-approve after ${settings.overrideFallbackMin} minutes so crews aren't stuck.` : "Trusted leads sign off alone; review these as spot-checks."}</p>
      </header>
      {requests.length > 0 && (
        <section className="card-w">
          <h2 className="h2">Quote requests</h2>
          <ul className="grid gap-2 mt-2 text-sm">{requests.map((j) => <li key={j.id}><Link className="text-brand font-semibold hover:underline" href={`/office/jobs/${j.code}`}>{j.code}</Link> · {j.client.company ?? j.client.name} · {j.site.address}, {j.site.city}</li>)}</ul>
        </section>
      )}
      <section className="grid gap-4">
        <h2 className="h2">Waiting ({pending.length})</h2>
        {pending.length === 0 && <Empty>No overrides waiting.</Empty>}
        {pending.map((o) => {
          const s = o.section, j = s.room.job;
          const fails = s.photos.filter((p) => p.qcResult === "reclean_required");
          const findings = parse<{ issue: string; where?: string; fix: string }[]>(fails[0]?.qcFindings, []);
          const mins = Math.max(0, Math.round((+o.fallbackAt - Date.now()) / 60000));
          return (
            <article key={o.id} className="card-w grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-5">
              <div className="grid grid-cols-2 gap-2">
                {s.photos.slice(0, 4).map((p) => (
                  <figure key={p.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photoUrl(p.path)} alt={`${s.room.name}, ${s.name}`} className="rounded-lg w-full aspect-[4/3] object-cover bg-panel" />
                    <figcaption className="text-xs text-mute mt-1">{time(p.takenAt)} · {p.qcResult === "pass" ? "AI pass" : "AI: still required"}</figcaption>
                  </figure>
                ))}
              </div>
              <div className="grid gap-3 content-start text-sm">
                <p className="text-mute"><Link href={`/office/jobs/${j.code}`} className="text-brand font-semibold">{j.code}</Link> · {j.site.address}, {j.site.city}</p>
                <h3 className="text-lg font-bold">{s.room.name}: {s.name}</h3>
                {findings.length > 0 && <div><b>AI said:</b><ul className="list-disc pl-5">{findings.map((f, i) => <li key={i}>{f.issue}{f.where ? ` (${f.where})` : ""}</li>)}</ul></div>}
                <p><b>{o.lead.name} (lead):</b> &ldquo;{o.reason}&rdquo;</p>
                <p><Badge tone="warn">Auto-approves in {mins} min ({time(o.fallbackAt)})</Badge></p>
                <form action={decideOverride} className="grid gap-2">
                  <input type="hidden" name="id" value={o.id} />
                  <label className="label">Note to the lead (optional)<input name="note" className="input" /></label>
                  <div className="flex gap-2"><button formAction={approveOverride} className="btn-ok flex-1">Approve, mark done</button><button formAction={rejectOverride} className="btn-bad flex-1">Send back to re-clean</button></div>
                </form>
              </div>
            </article>
          );
        })}
      </section>
      <section className="card-w !p-0 overflow-x-auto">
        <h2 className="h2 px-5 pt-4">Recent decisions</h2>
        <table className="tbl mt-2"><thead><tr><th>When</th><th>Job · area</th><th>Lead</th><th>Result</th><th>Note</th></tr></thead>
          <tbody>{recent.map((o) => <tr key={o.id}><td>{dateTime(o.decidedAt)}</td><td>{o.section.room.job.code} · {o.section.room.name}, {o.section.name}</td><td>{o.lead.name}</td><td><Badge tone={o.status === "rejected" ? "bad" : o.status === "auto_approved" ? "warn" : "ok"}>{o.status.replace("_", "-")}</Badge></td><td>{o.decidedBy?.name ? `${o.decidedBy.name}: ` : ""}{o.officeNote}</td></tr>)}</tbody>
        </table>
        {recent.length === 0 && <Empty>None yet.</Empty>}
      </section>
    </div>
  );
}
