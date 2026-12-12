import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { torontoDay } from "@/lib/format";
import { ScanPanel } from "./ScanPanel";

export const dynamic = "force-dynamic";

export default async function Scan({ searchParams }: { searchParams: Promise<{ job?: string; mode?: string }> }) {
  const u = await requireUser(["lead", "crew"]);
  const sp = await searchParams;
  const jobs = await db.job.findMany({
    where: { OR: [{ leadId: u.id }, { crew: { some: { userId: u.id } } }], AND: [{ OR: [{ scheduledStart: { gte: torontoDay(-1).start, lt: torontoDay(2).end } }, { status: { in: ["in_progress", "qc_review"] } }] }] },
    include: { site: true, equipment: true },
    orderBy: { scheduledStart: "asc" },
  });
  const code = sp.job ?? jobs[0]?.code ?? null;
  const j = jobs.find((x) => x.code === code);
  const kinds = ["vacuum", "scrubber", "ladder", "bin", "steam"];
  const suggested = j ? await db.equipment.findMany({ where: { OR: [{ jobId: j.id }, { jobId: null, kind: { in: kinds } }] }, orderBy: { tag: "asc" } }) : [];
  return (
    <div className="grid gap-4">
      <h1 className="h1">Scan equipment</h1>
      <ScanPanel jobs={jobs.map((x) => ({ code: x.code, label: `${x.code} · ${x.site.city}` }))} code={code} mode={sp.mode === "in" ? "in" : "out"}
        onJob={j ? j.equipment.map((e) => ({ tag: e.tag, name: e.name })) : []}
        shop={suggested.filter((e) => !e.jobId).map((e) => ({ tag: e.tag, name: e.name }))} />
      <p className="text-xs text-mute">Anything still out at the end of the job alerts the office. Wrong job? The app warns you if a tag is booked to another site.</p>
    </div>
  );
}
