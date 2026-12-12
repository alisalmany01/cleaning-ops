import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Badge } from "@/components/ui";
import { parse } from "@/lib/json";
import { LEVELS, PROMOTION } from "@/lib/growth";
import { ModuleCard } from "./ModuleCard";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function CrewTraining() {
  const u = await requireUser(["lead", "crew"]);
  const [mods, prog, fails] = await Promise.all([
    db.trainingModule.findMany({ orderBy: { title: "asc" } }),
    db.trainingProgress.findMany({ where: { userId: u.id } }),
    db.photo.findMany({ where: { takenById: u.id, qcResult: "reclean_required", takenAt: { gte: new Date(Date.now() - 7 * 864e5) } }, select: { qcFindings: true } }),
  ]);
  // suggest modules from this week's failed photo checks
  const issues = fails.flatMap((f) => parse<{ issue: string }[]>(f.qcFindings, []).map((x) => x.issue.toLowerCase()));
  const haze = issues.filter((i) => i.includes("haze") || i.includes("grout")).length;
  const promo = PROMOTION.find((p) => p.from === (u.level ?? "crew"));
  const now = new Date();
  const visible = mods.filter((m) => m.forLevel !== "lead" || u.role === "lead");
  return (
    <div className="grid gap-4">
      <header><h1 className="h1">Training</h1><p className="text-sm text-mute">{LEVELS[u.level ?? "crew"]}{promo ? ` · next: ${LEVELS[promo.to]}` : ""} · <Link href="/crew/credits" className="text-brand">My credits →</Link></p></header>
      {haze > 0 && (
        <section className="card-w border-hv">
          <p className="text-xs font-bold text-mute uppercase">From your photo checks this week</p>
          <p className="font-semibold">Grout haze came up {haze} time{haze > 1 ? "s" : ""}</p>
          <p className="text-sm">3-minute module: spotting haze in raking light and removing it without hurting the tile.</p>
        </section>
      )}
      {visible.map((m) => {
        const p = prog.find((x) => x.moduleId === m.id);
        const overdue = p?.dueAt && p.dueAt < now;
        const status = !p ? <Badge>Not started</Badge> : overdue ? <Badge tone="bad">Refresh due</Badge> : <Badge tone="ok">✓ Done</Badge>;
        return <ModuleCard key={m.id} id={m.id} title={m.title} summary={m.summary} minutes={m.minutes} status={status} done={!!p && !overdue} quiz={parse(m.quiz, null)} />;
      })}
    </div>
  );
}
