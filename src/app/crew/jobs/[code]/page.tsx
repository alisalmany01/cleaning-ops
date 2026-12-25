import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PhotoInput } from "@/components/PhotoInput";
import { requireUser } from "@/lib/auth";
import { sectionDone, time } from "@/lib/format";
import { Progress, Badge } from "@/components/ui";
import { logDamage } from "../../actions";

export const dynamic = "force-dynamic";

export default async function CrewJob({ params }: { params: Promise<{ code: string }> }) {
  const u = await requireUser(["lead", "crew"]);
  const { code } = await params;
  const j = await db.job.findUnique({ where: { code }, include: { site: true, crew: true, damage: true, roomsList: { orderBy: { order: "asc" }, include: { sections: true } } } });
  if (!j || (j.leadId !== u.id && !j.crew.some((c) => c.userId === u.id))) notFound();
  return (
    <div className="grid gap-4">
      <Link href="/crew" className="text-sm text-brand min-h-11 flex items-center">← Today</Link>
      <header><p className="text-xs text-mute font-bold">{j.code}</p><h1 className="h1">Rooms</h1><p className="text-sm text-mute">{j.site.address}, {j.site.city}. Top to bottom, dry before wet. Photograph each section when it&rsquo;s done.</p></header>
      <ul className="grid gap-2">
        {j.roomsList.map((r) => {
          const done = r.sections.filter((s) => sectionDone(s.status)).length;
          const flag = r.sections.find((s) => ["reclean", "override_rejected"].includes(s.status)) ? <Badge tone="bad">Re-clean</Badge> : r.sections.some((s) => s.status === "override_pending") ? <Badge tone="warn">Waiting on office</Badge> : done === r.sections.length ? <Badge tone="ok">✓ Done</Badge> : null;
          return (
            <li key={r.id}>
              <Link href={`/crew/jobs/${code}/rooms/${r.id}`} className="card-w !p-4 flex justify-between items-center gap-3 hover:border-brand">
                <span className="font-semibold">{r.name}<span className="block text-xs text-mute font-normal">{r.sections.length} sections</span></span>
                <span className="grid justify-items-end gap-1">{flag}<Progress value={done} max={r.sections.length} /></span>
              </Link>
            </li>
          );
        })}
      </ul>
      <section className="card-w grid gap-3">
        <h2 className="h2">Pre-existing damage</h2>
        <p className="text-sm text-mute">Photograph anything damaged before you start, so it&rsquo;s time-stamped and shared with the client.</p>
        {j.damage.map((d) => <p key={d.id} className="text-sm bg-amber-50 rounded-lg p-2">{time(d.at)}: {d.note}</p>)}
        <form action={logDamage} className="grid gap-2">
          <input type="hidden" name="code" value={code} />
          <label className="label">What and where<input name="note" className="input" required placeholder="Chip on kitchen island edge" /></label>
          <label className="label">Photo<PhotoInput name="photo" accept="image/*" capture="environment" /></label>
          <button className="btn">Log damage</button>
        </form>
      </section>
    </div>
  );
}
