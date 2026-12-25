import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { torontoDay, time, date, PHASES, sectionDone } from "@/lib/format";
import { Stat, StatusBadge, Progress, Badge, Empty } from "@/components/ui";
import { PassRateChart } from "@/components/PassRateChart";

export const dynamic = "force-dynamic";

export default async function OfficeToday() {
  await requireUser(["office"]);
  const { start, end } = torontoDay();
  const jobs = await db.job.findMany({
    where: { scheduledStart: { gte: start, lt: end }, status: { in: ["scheduled", "in_progress", "qc_review", "complete"] } },
    include: { site: true, lead: true, crew: { include: { user: true } }, roomsList: { include: { sections: true } }, checkIns: { include: { user: true }, orderBy: { at: "asc" } } },
    orderBy: { scheduledStart: "asc" },
  });
  const weekAgo = torontoDay(-6).start;
  const [pendingOv, requests, photos7, lowSupplies, missingGear, trainingOverdue, unpaid] = await Promise.all([
    db.override.findMany({ where: { status: "pending" }, include: { section: { include: { room: { include: { job: true } } } }, lead: true } }),
    db.job.findMany({ where: { status: "requested" }, include: { site: true, client: true } }),
    db.photo.findMany({ where: { takenAt: { gte: weekAgo }, qcResult: { not: null } }, select: { takenAt: true, qcResult: true, sectionId: true } }),
    db.supply.findMany(),
    db.equipment.findMany({ where: { job: { status: { in: ["complete", "invoiced", "paid", "reviewed"] } } }, include: { job: true } }),
    db.trainingProgress.count({ where: { dueAt: { lt: new Date() } } }),
    db.invoice.aggregate({ where: { status: "sent" }, _sum: { balance: true }, _count: true }),
  ]);
  const low = lowSupplies.filter((s) => s.onHand < s.reorderAt);

  // crew expected today vs checked in
  const expected = jobs.flatMap((j) => [j.leadId, ...j.crew.map((c) => c.userId)].filter(Boolean).map((uid) => ({ j, uid: uid as string })));
  const checked = expected.filter(({ j, uid }) => j.checkIns.some((c) => c.userId === uid && c.accepted));
  const late = jobs.flatMap((j) => j.checkIns.filter((c) => c.late)).length;

  const sections = jobs.flatMap((j) => j.roomsList.flatMap((r) => r.sections));
  const passed = sections.filter((s) => sectionDone(s.status)).length;

  // first-photo pass rate per day, 7 days: a section's first QC photo of the day passed
  const days = Array.from({ length: 7 }, (_, i) => torontoDay(i - 6));
  const series = days.map(({ start: s, end: e }) => {
    const firsts = new Map<string, string>();
    for (const p of photos7.filter((p) => p.takenAt >= s && p.takenAt < e).sort((a, b) => +a.takenAt - +b.takenAt))
      if (p.sectionId && !firsts.has(p.sectionId)) firsts.set(p.sectionId, p.qcResult!);
    const n = firsts.size;
    const ok = [...firsts.values()].filter((r) => r === "pass").length;
    return { label: date(s).split(",")[0], rate: n ? Math.round((ok / n) * 100) : null, n };
  });
  const todayRate = series[6].rate;
  const valid = series.filter((d) => d.rate != null);
  const avg = valid.length ? Math.round(valid.reduce((a, d) => a + d.rate!, 0) / valid.length) : null;

  const alerts: { tone: "warn" | "bad" | "ok" | "info"; text: React.ReactNode; href: string }[] = [
    ...pendingOv.map((o) => ({ tone: "warn" as const, href: "/office/approvals", text: <>{o.section.room.job.code} · {o.section.room.name}: {o.lead.name} overrode &ldquo;Cleaning still required&rdquo; on {o.section.name.toLowerCase()}. Auto-approves at {time(o.fallbackAt)}</> })),
    ...requests.map((j) => ({ tone: "info" as const, href: `/office/jobs/${j.code}`, text: <>New quote request {j.code} from {j.client.company ?? j.client.name}, {j.site.city}, for {date(j.requestedDate)}.</> })),
    ...missingGear.map((e) => ({ tone: "bad" as const, href: "/office/inventory", text: <>{e.tag} {e.name.toLowerCase()} not scanned back since {e.job?.code}.</> })),
    ...jobs.filter((j) => j.status === "qc_review").map((j) => ({ tone: "ok" as const, href: `/office/jobs/${j.code}`, text: <>{j.code}: all rooms passed. {j.lead?.name} is doing the final walkthrough.</> })),
  ];

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap justify-between items-end gap-4">
        <div>
          <p className="text-sm text-mute">{date(new Date())} · GTA</p>
          <h1 className="h1">Today&rsquo;s operations</h1>
          <p className="text-mute">{jobs.length} job sites, {expected.length} crew scheduled.</p>
        </div>
        <Link href="/office/jobs?status=requested" className="btn-pri">Review requests</Link>
      </header>

      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3" aria-label="Key numbers">
        <Stat label="Crew checked in" value={`${checked.length} / ${expected.length}`} sub={late ? `${late} late` : "All on time"} tone={late ? "warn" : undefined} />
        <Stat label="Room sections passed" value={`${passed} / ${sections.length}`} sub={`across ${jobs.length} sites`} />
        <Stat label="First-photo pass rate" value={todayRate != null ? `${todayRate}%` : "—"} sub={avg != null ? `7-day avg ${avg}%` : "No checks yet"} />
        <Stat label="Overrides to approve" value={pendingOv.length} sub="from crew leads" tone={pendingOv.length ? "warn" : undefined} href="/office/approvals" />
        <Stat label="Unpaid invoices" value={unpaid._count} sub={unpaid._sum.balance ? `$${Math.round(unpaid._sum.balance / 100).toLocaleString("en-CA")} outstanding` : "All paid"} href="/office/jobs?status=invoiced" />
      </section>

      <div className="grid lg:grid-cols-[1fr_360px] gap-6 items-start">
        <section className="card-w !p-0 overflow-hidden">
          <h2 className="h2 px-5 pt-4">Jobs on site today</h2>
          <div className="overflow-x-auto">
            <table className="tbl mt-2">
              <thead><tr><th>Job</th><th>Type</th><th>Crew</th><th>Sections passed</th><th>Status</th></tr></thead>
              <tbody>
                {jobs.map((j) => {
                  const secs = j.roomsList.flatMap((r) => r.sections);
                  return (
                    <tr key={j.id} className="hover:bg-panel">
                      <td><Link href={`/office/jobs/${j.code}`} className="font-semibold text-brand underline-offset-2 hover:underline">{j.code}</Link><div className="text-mute">{j.site.address}{j.site.unit ? `, ${j.site.unit}` : ""}, {j.site.city}</div></td>
                      <td><span className="capitalize">{j.sector}</span> · {PHASES[j.phase].toLowerCase()}<div className="text-mute">Starts {time(j.scheduledStart)}</div></td>
                      <td>{j.lead?.name ?? <Badge tone="bad">No lead</Badge>}{j.crew.length > 0 && <div className="text-mute">{j.crew.map((c) => c.user.name).join(", ")}</div>}</td>
                      <td><Progress value={secs.filter((s) => sectionDone(s.status)).length} max={secs.length} label={`${j.code} sections passed`} /></td>
                      <td><StatusBadge status={j.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {jobs.length === 0 && <Empty>No jobs scheduled today.</Empty>}
          </div>
        </section>

        <section className="card-w">
          <h2 className="h2">Needs your eye</h2>
          <ul className="grid gap-2 mt-3">
            {alerts.map((a, i) => (
              <li key={i}>
                <Link href={a.href} className={`block text-sm rounded-lg p-3 border-l-0 hover:ring-2 hover:ring-brand/20 ${a.tone === "bad" ? "bg-red-50" : a.tone === "warn" ? "bg-amber-50" : a.tone === "ok" ? "bg-green-50" : "bg-blue-50"}`}>{a.text}</Link>
              </li>
            ))}
            {alerts.length === 0 && <Empty>Nothing waiting.</Empty>}
          </ul>
        </section>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <section className="card-w lg:col-span-1">
          <h2 className="h2">Check-ins</h2>
          <ul className="grid gap-2 mt-3 text-sm">
            {expected.map(({ j, uid }) => {
              const c = j.checkIns.filter((c) => c.userId === uid).at(-1);
              const name = j.lead?.id === uid ? j.lead.name : j.crew.find((x) => x.userId === uid)?.user.name;
              return (
                <li key={j.id + uid} className="flex justify-between gap-3">
                  <span><b>{name}</b> · {j.code}</span>
                  {!c ? <Badge tone="mute">Not checked in</Badge> : !c.accepted ? <Badge tone="bad">Outside {c.distanceM! >= 1000 ? `${(c.distanceM! / 1000).toFixed(1)} km` : `${Math.round(c.distanceM!)} m`}</Badge> : <Badge tone={c.late ? "warn" : "ok"}>{time(c.at)} · {c.method === "qr" ? "QR sign" : `${Math.round(c.distanceM ?? 0)} m`}{c.late ? " · late" : ""}</Badge>}
                </li>
              );
            })}
          </ul>
        </section>
        <section className="card-w">
          <h2 className="h2">First-photo pass rate, 7 days</h2>
          <p className="text-sm text-mute">Share of room sections that passed the AI check on the first photo.</p>
          <PassRateChart data={series} />
        </section>
        <section className="card-w">
          <h2 className="h2">Restock and follow-ups</h2>
          <ul className="grid gap-2 mt-3 text-sm">
            {low.map((s) => <li key={s.id} className="flex justify-between gap-2"><span>{s.name}</span><Badge tone="warn">{s.onHand} left</Badge></li>)}
            {trainingOverdue > 0 && <li className="flex justify-between gap-2"><span>Training refreshers overdue</span><Badge tone="bad">{trainingOverdue}</Badge></li>}
          </ul>
          <Link href="/office/inventory" className="text-sm text-brand font-semibold mt-3 inline-block">Open inventory →</Link>
        </section>
      </div>
    </div>
  );
}
