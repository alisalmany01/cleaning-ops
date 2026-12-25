import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dateTime } from "@/lib/format";
import { Badge, Stat } from "@/components/ui";
import { addEquipment, adjustSupply, markEquipmentReturned } from "../actions";

export const dynamic = "force-dynamic";
const DONE = ["complete", "invoiced", "paid", "reviewed"];

export default async function Inventory() {
  await requireUser(["office"]);
  const [eq, supplies] = await Promise.all([
    db.equipment.findMany({ orderBy: { tag: "asc" }, include: { job: { include: { site: true } }, scans: { orderBy: { at: "desc" }, take: 1, include: { user: true } } } }),
    db.supply.findMany({ orderBy: { name: "asc" } }),
  ]);
  const out = eq.filter((e) => e.jobId && !DONE.includes(e.job!.status));
  const missing = eq.filter((e) => e.jobId && DONE.includes(e.job!.status));
  const low = supplies.filter((s) => s.onHand < s.reorderAt);
  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap justify-between gap-3 items-end">
        <div><h1 className="h1">Equipment and supplies</h1><p className="text-mute">Every big tool has a QR tag. Crews scan it out to a job and back into the shop.</p></div>
        <Link href="/office/inventory/tags" className="btn">Print QR tags</Link>
      </header>
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Out on jobs" value={out.length} />
        <Stat label="In the shop" value={eq.length - out.length - missing.length} />
        <Stat label="Not scanned back" value={missing.length} tone={missing.length ? "bad" : undefined} />
        <Stat label="Supplies below reorder" value={low.length} tone={low.length ? "warn" : undefined} />
      </section>
      <section className="card-w !p-0 overflow-x-auto">
        <h2 className="h2 px-5 pt-4">Equipment (tagged)</h2>
        <p className="text-sm text-mute px-5">Location is the last scan.</p>
        <table className="tbl mt-2">
          <thead><tr><th>Tag</th><th>Equipment</th><th>Where it is</th><th>Last scan</th><th>Condition</th><th></th></tr></thead>
          <tbody>
            {eq.map((e) => {
              const isMissing = missing.includes(e);
              return (
                <tr key={e.id}>
                  <td className="font-mono font-semibold">{e.tag}</td>
                  <td>{e.name}</td>
                  <td>{isMissing ? <Badge tone="bad">Last seen {e.job!.code} · {e.job!.site.city}</Badge> : e.job ? <Link className="text-brand" href={`/office/jobs/${e.job.code}`}>{e.job.code} · {e.job.site.city}</Link> : "Shop"}</td>
                  <td>{dateTime(e.lastScanAt)}{e.scans[0] && ` · ${e.scans[0].user.name}`}</td>
                  <td>{e.condition}</td>
                  <td>{e.jobId && <form action={markEquipmentReturned}><input type="hidden" name="id" value={e.id} /><button className="text-sm text-brand underline">Mark in shop</button></form>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <form action={addEquipment} className="flex flex-wrap gap-2 p-5 border-t border-line items-end">
          <label className="label">Tag<input name="tag" className="input !min-h-10 w-28" placeholder="VAC-04" required /></label>
          <label className="label flex-1 min-w-48">Name<input name="name" className="input !min-h-10" placeholder="HEPA vacuum with dust extractor" required /></label>
          <label className="label">Type<select name="kind" className="input !min-h-10">{["vacuum", "steam", "scrubber", "scraper", "ladder", "bin", "duster", "other"].map((k) => <option key={k}>{k}</option>)}</select></label>
          <button className="btn-pri">Add equipment</button>
        </form>
      </section>
      <section className="card-w !p-0 overflow-x-auto">
        <h2 className="h2 px-5 pt-4">Supplies</h2>
        <p className="text-sm text-mute px-5">Counted, not tagged. Crews tick them off on each job&rsquo;s kit list.</p>
        <table className="tbl mt-2">
          <thead><tr><th>Supply</th><th>Used for</th><th>Safety</th><th>On hand</th><th>Reorder at</th><th>Status</th></tr></thead>
          <tbody>{supplies.map((s) => (
            <tr key={s.id}>
              <td className="font-semibold">{s.name}</td><td>{s.usedFor}</td><td className="text-mute">{s.safety}</td>
              <td><form action={adjustSupply} className="flex gap-1"><input type="hidden" name="id" value={s.id} /><input name="onHand" type="number" min={0} defaultValue={s.onHand} className="input !min-h-9 w-20" aria-label={`${s.name} on hand`} /><button className="btn !min-h-9 !px-2">Save</button></form></td>
              <td className="tabular-nums">{s.reorderAt}</td>
              <td>{s.onHand < s.reorderAt ? <Badge tone="warn">Reorder</Badge> : <Badge tone="ok">OK</Badge>}</td>
            </tr>
          ))}</tbody>
        </table>
      </section>
    </div>
  );
}
